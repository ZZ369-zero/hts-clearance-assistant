// Only accept the exact "cents per item plus percentage" form, never a range or a parts formula.
export function pieceRule(value) {
  const parts = String(value || "").trim().match(/^(\d+(?:\.\d+)?)\s*¢\s*each\s*\+\s*(\d+(?:\.\d+)?)\s*%$/i);
  return parts ? { cents: Number(parts[1]), rate: Number(parts[2]) } : null;
}

export function combinedRate(general, surcharge) {
  const text = String(general || "").trim();
  const piece = pieceRule(text);
  const base = piece ? piece.rate : /^free$/i.test(text) ? 0 :
    /^\d+(?:\.\d+)?\s*%$/.test(text) ? parseFloat(text) : null;
  if (base == null || !/^\d+(?:\.\d+)?%$/.test(surcharge)) return "待核算";
  return Number((base + parseFloat(surcharge)).toFixed(5)) + "%";
}

const other = /^other\s*[:.]?$/i;
const parts = /^(?:other )?parts(?: and accessories)?\s*[:.]?$/i;
const qualifier = /^(?:of |for |made of |cellular\b|noncellular\b)/i;
const trimLabel = text => String(text || "").replace(/\s*[:：。.]+$/, "").trim();

// Only add context to a generic leaf. Keep all intervening levels in the
// original classification path, including uncoded headings and repeated Other.
export function productTitle(path, chinese, english) {
  const leaf = path.at(-1);
  const zh = chinese(leaf), en = english(leaf);
  const context = [];
  if (other.test(en) || parts.test(en)) {
    for (let i=path.length-2; i>=0 && context.length<3; i--) {
      const parent=path[i], text=english(parent);
      if (!text || other.test(text)) continue;
      context.unshift(parent);
      if (!parts.test(text) && !qualifier.test(text)) break;
    }
  }
  // A long heading is a list of alternatives. Never turn a truncated first
  // alternative into the product name. Keep the source intact for expansion.
  const prefix = [];
  let preview = "";
  for (const item of context) {
    const label = trimLabel(chinese(item));
    if (label && label.length<=42 && !/[a-z]{6}/i.test(label)) {
      prefix.push(label);
    } else {
      preview = chinese(item) || english(item);
      const parent = path.slice(0,path.indexOf(item)+1).reverse().find(r=>r.htsno);
      if (parent && !prefix.length) prefix.push((parent.htsno.length===4 ? "品目 " : "上级 ") + parent.htsno);
    }
  }
  const title = [...prefix, context.length ? trimLabel(zh || en) : zh || en].filter(Boolean).join(" › ");
  return {title:title || "请核对商品归类", english:zh ? en : "", chinese:Boolean(zh), context, preview};
}

export function readLibrary() {
  try {
    const saved = JSON.parse(localStorage.getItem("hts-product-library-v1"));
    const valid = item => item && typeof item.title === "string" && /^[\d.]{2,16}$/.test(item.code) && item.origin === "CN";
    return { favorites: saved.favorites.filter(valid), viewed: saved.viewed.filter(valid).slice(0, 20) };
  } catch {
    return { favorites: [], viewed: [] };
  }
}

export function updateViewed(list, snapshot) {
  // Preserve older estimates when conditions, day or rates differ.
  const fingerprint = ({ time, ...rest }) => JSON.stringify(rest);
  return [snapshot, ...list.filter(item => fingerprint(item) !== fingerprint(snapshot))].slice(0, 20);
}
