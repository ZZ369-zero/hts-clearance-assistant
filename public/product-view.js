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

export function productTitle(path, chinese, english) {
  const leaf = path.at(-1);
  const zh = chinese(leaf);
  const en = english(leaf);
  const generic = /^(?:other|其他|其它|其余)[:：.。]?$/i;
  const parent = path.slice(0, -1).reverse().find(item => !generic.test(english(item)) && english(item));
  const context = parent && generic.test(zh || en) ? chinese(parent) || english(parent) : "";
  return { title: [context, zh || en].filter(Boolean).join(" › ") || "请核对商品归类",
    english: zh ? en : "", chinese: Boolean(zh) };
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
