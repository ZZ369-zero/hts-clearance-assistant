import { pieceRule } from "./product-view.js?v=20261231-16";
import { feedMinutes, graceMinutes } from "./source-health.js?v=20261230-review-1";

// CBP CSMS 69326983 and USITC 2026 Rev 24 and 2027 Basic, Chapter 99, subchapter III,
// note 52(a), (b), (g) and (h). Never use the China defaults in this path.
// Pages 566–578 and the country heading text were compared across both
// editions. A new revision still requires a separate review.
export const reviewedOriginEdition = release => ["2026HTSRev24","2027HTSBasic"].includes(release);
const countries = {
  VN: { country: "Vietnam", code: "9903.05.84", rate: 12.5 },
  IN: { country: "India", code: "9903.05.44", rate: 10 },
  CA: { country: "Canada", code: "9903.05.29", rate: 10, agreement: "9903.05.93", note: "g" },
  MX: { country: "Mexico", code: "9903.05.55", rate: 10, agreement: "9903.05.94", note: "h" }
};
const effective = "2026-07-24T04:01:00.000Z";
const ordinary = "The duty provided in the applicable subheading";
const note = "of U.S. note 52 to this subchapter";
const clean = s => String(s || "").trim().replace(/[–-]\s*/g,"-");
const unique = rows => rows.length === 1 ? rows[0] : null;
const pending = issue => ({issue});

function matchesHeading(row, description, rate = ordinary) {
  return row && clean(row.description) === description &&
    (!row.descriptionEn || clean(row.descriptionEn) === description) &&
    row.general === rate && row.special === rate;
}

function active(rule) {
  return rule?.status === "active" && rule.effectiveFrom === effective && rule.effectiveTo === "";
}

async function matchesList(rule) {
  if (!active(rule) || rule.code !== "9903.05.86" || rule.matchType !== "exact-hts" ||
      !Array.isArray(rule.codes) || rule.codes.length !== 856 || !globalThis.crypto?.subtle) return false;
  // Official 8-digit entries on PDF pages 567–570, sorted and joined with "|".
  const bytes = new TextEncoder().encode([...rule.codes].sort().join("|"));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, b=>b.toString(16).padStart(2,"0")).join("") ===
    "a145a4ae7a4a9407311ca9fee35fa1b5bac76d5c78d5753c5142a542607c4861";
}

export async function assessOrigin({origin, row, manifest, index, chapter, policy, exemptions, now = Date.now()}) {
  const target = Object.hasOwn(countries, origin) && countries[origin];
  const code = String(row?.htsno || "");
  if (!target || !/^(?:\d{10}|\d{4}\.\d{2}\.\d{2}\.\d{2})$/.test(code) ||
      Number(code.slice(0,2)) < 1 || Number(code.slice(0,2)) > 97)
    return pending("仅支持第 01–97 章普通商业进口，请选择完整十位商品号。");
  if (!reviewedOriginEdition(manifest?.release?.name))
    return pending("税表版本与已复核的注释 52 不一致，待重新核对。");

  const dates = {htsStatus:manifest.htsFetchedAt, chapter99:chapter?.generatedAt,
    policyRules:policy?.generatedAt, forcedLaborExemptions:exemptions?.generatedAt};
  let asOf = now, staleAt = Infinity;
  for (const [id,stamp] of Object.entries(dates)) {
    const source = unique((manifest.sources || []).filter(s=>s.id===id))?.state;
    const audit = manifest.integrity?.[id], time = Date.parse(stamp);
    if (!source || source.status !== "ok" || source.detail?.fetchedAt !== stamp ||
        source.detail?.retainedPreviousRules || source.detail?.retainedPreviousRows ||
        !audit || audit.invalid !== 0 || audit.warning ||
        manifest.failedSources?.some(s=>(s.id || s)===id) ||
        !(time >= Date.parse(effective) && time <= now + 60000))
      return pending("税表、政策或排除清单缺失、过期沿用或版本不一致，请核对数据中心。");
    asOf = Math.min(asOf,time);
    staleAt = Math.min(staleAt,time + (feedMinutes[id]+graceMinutes)*60000);
  }
  const digits = code.replaceAll(".","");
  const item = unique((index?.value || []).filter(r=>r.htsno?.replaceAll(".","")===digits));
  if (!item || index.generatedAt !== chapter.generatedAt || index.value.length !== manifest.counts?.searchRows ||
      item.general !== row.general || item.special !== row.special || item.status ||
      item.quotaQuantity || item.effectivePeriod)
    return pending("税号或税率未通过索引核对，配额和特定有效期需单独核实。");
  const {country,rate,agreement} = target;
  const rule = unique((policy?.rules || []).filter(r=>r.country===country && r.policyType==="forcedLabor"));
  const heading = hts => unique((chapter?.value || []).filter(r=>r.htsno===hts));
  const range = "9903.05.85-9903.05." + (origin==="CA" ? "93" : origin==="MX" ? "92 and 9903.05.94" : "92");
  const text = "Except for products described in headings " + range + ", articles the product of " +
    country + ", as provided for in U.S. note 52 to this subchapter";
  const duty = ordinary + " + " + rate + "%";
  if (policy?.status !== "ok" || !active(rule) || rule.code!==target.code || rule.rate!==rate ||
      rule.originCountries?.length!==1 || rule.originCountries[0]!==country ||
      clean(rule.exemptionsText)!==range || rule.chapter99Row?.htsno!==target.code ||
      !matchesHeading(rule.chapter99Row,text,duty) || !matchesHeading(heading(target.code),text,duty))
    return pending("原产国、附加税率或排除范围与 Chapter 99 不一致。");
  if (!matchesHeading(heading("9903.05.86"),"Articles provided for in subdivision (b) "+note) ||
      !await matchesList(exemptions?.rules?.["9903.05.86"]))
    return pending("无法验证注释 52(b) 排除清单，请核对 USITC 原文。");
  for (const suffix of [87,88,89,90,91,92]) {
    const key = "9903.05."+suffix, conditional = heading(key);
    if (!active(exemptions.rules[key]) || exemptions.rules[key].code !== key ||
        !conditional?.description || conditional.general!==ordinary || conditional.special!==ordinary)
      return pending("条件排除条款缺失或发生变化，需核实 "+key+"。");
  }
  const eight = digits.slice(0,4)+"."+digits.slice(4,6)+"."+digits.slice(6,8);
  const excluded = exemptions.rules["9903.05.86"].codes.includes(eight);
  // Chapter-wide hints are too broad to infer even a product match.
  const hints = ["9903.05.87","9903.05.88","9903.05.89"].filter(key=>{
    const entry = exemptions.rules[key];
    return entry.codes.some(c=>{
      const prefix = c.replaceAll(".","");
      return [8,10].includes(prefix.length) && digits.startsWith(prefix);
    });
  });
  const general = (item.general || "").trim();
  const piece = pieceRule(general);
  const base = piece ? piece.rate : /^Free$/i.test(general) ? 0 :
    /^\d+(?:\.\d+)?\s*%$/.test(general) ? parseFloat(general) : null;
  // S and S+ are not proof of origin. Do not automate quotas or special chapter entries.
  const freePrograms = item.special?.match(/^Free\s*\(([^()]+)\)$/i)?.[1].split(",").map(t=>t.trim());
  const allowAgreement = Boolean(agreement && (base === 0 && !piece || freePrograms?.includes("S")) &&
    matchesHeading(heading(agreement),"Articles the product of "+country+
      ", as provided for in subdivision ("+target.note+") "+note));
  return {...target, release:manifest.release.name, dates, base, cents:piece?.cents || 0, excluded, eight, hints, allowAgreement, asOf, staleAt};
}

// A blank scenario never resolves a conditional exclusion or even assumes the
// surcharge applies. Only the enumerated note 52(b) list applies by code alone.
export function originScenario(report, choice, value, quantity) {
  if (!report || report.issue || report.base == null) return null;
  const agreement = choice === "usmca" && report.allowAgreement;
  const base = agreement ? 0 : report.base, cents = agreement ? 0 : report.cents;
  const exclusion = report.excluded ? "9903.05.86" : agreement ? report.agreement : "";
  const extra = exclusion ? 0 : report.rate;
  const resolved = !!exclusion || choice === "charge";
  const combined = resolved ? Number((base+extra).toFixed(6)) : null;
  const result = {base, cents, extra, exclusion, combined, agreement};
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value) || !(Number(value)>0))
    return {...result, issue:"请输入大于零的完税价格，最多 12 位整数和 2 位小数。"};
  if (cents && !/^[1-9]\d{0,9}$/.test(quantity))
    return {...result, issue:"含从量税，请填写正整数件数，最多 10 位。"};
  const baseAmount = (Number(value)*base+(cents ? Number(quantity)*cents : 0))/100;
  const extraAmount = Number(value)*extra/100;
  return {...result, baseAmount, extraAmount, total:resolved ? baseAmount+extraAmount : null};
}
