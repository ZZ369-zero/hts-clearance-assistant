import { depositTables } from "./deposit-tables.js?v=20261231-8";

const names = new Map([
  ["Fiberglass Door Panels","玻璃纤维门板"],
  ["Hardwood and Decorative Plywood","硬木及装饰胶合板"],
  ["Lysine","赖氨酸"],
  ["Van-Type Trailers and Subassemblies Thereof","厢式挂车及其分总成"]
]);

export function depositProductName(record) {
  const table = depositTables[record?.case];
  return table && table.product === record.product ? names.get(record.product) || "" : "";
}

// Only pass the evidence key through /api/adcvd. Product matching must never
// supply a calculator rate. The UI looks up the pinned rows by this key.
export function depositReview(record, snapshot, reference) {
  const id = record?.case;
  const table = Object.hasOwn(depositTables,id) && depositTables[id];
  if (!table) return null;
  const expected = table.amendment || table.source;
  const through = snapshot?.discovery?.through;
  const paused = reason => ({id,paused:reason});
  if (snapshot?.discoveryError !== false || record.retained || snapshot.failed?.[id] ||
      !Number.isFinite(Date.parse(record.checkedAt)) || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || !new Date(through).toISOString().startsWith(through) ||
      through < expected.date) {
    return paused("公告或案件页核查不完整");
  }
  if (reference?.number !== expected.number || reference.date !== expected.date ||
      snapshot.discovery.multipleLatest?.includes(id)) {
    return paused("案号关联公告有变化或有多份同日公告");
  }
  if (record.product !== table.product || (record.scope?.digest || "") !== table.scope ||
      (!table.scope && (!record.noHts || record.codes?.length || record.prefixes?.length))) {
    return paused("企业表对应的商品或案件范围有变化");
  }
  return {id,number:expected.number,through};
}

export function tableFor(review) {
  if (!review || review.paused || !Object.hasOwn(depositTables,review.id)) return null;
  const table = depositTables[review.id];
  return (table.amendment || table.source).number === review.number ? table : null;
}

function normalizeName(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
}

// Text search returns candidates, never a legal entity identification.
// In particular an unknown name may not resolve to an all-others rate.
export function companyRows(review, ...terms) {
  const table = tableFor(review);
  if (!table) return [];
  const words = terms.filter(term=>term?.trim()).map(normalizeName);
  if (words.includes("")) return [];
  return table.rows.filter(row => !row.group && words.every(word =>
    [row.company,row.producer,row.exporter].some(name=>normalizeName(name).includes(word))));
}

// Summarize the same gates used on the product page, including dockets
// missing entirely from the current snapshot. Omit all monetary values.
export function depositAudit(snapshot, referenceFor) {
  const records = new Map([...snapshot.cases,...(snapshot.withoutHts || [])].map(r=>[r.case,r]));
  const paused = [];
  let available = 0, named = 0;
  for (const id of Object.keys(depositTables)) {
    const record = records.get(id);
    const review = depositReview(record,snapshot,referenceFor(record));
    if (!tableFor(review)) {
      paused.push({id,reason:review?.paused || "案件记录缺失"});
    } else {
      available++;
      named += companyRows(review).length;
    }
  }
  return {available,named,paused};
}

export function depositContext(id) {
  if (id === "A-570-223")
    return "初裁于 2026-10-01 公布。11 月 2 日仅更正一组产销关系，保证金指令追溯至 2026-10-01。";
  if (id === "C-570-224")
    return "按本令，2026-11-28 至 12-06 为临时措施空档，12-07 恢复收取。更早的入境请查初裁及相关指令。";
  if (id === "C-570-233")
    return "初裁要求分别核对生产商和出口商。两者均有单独税率且不同时取较高者，仅一方列名时按该方核查。";
  if (depositTables[id]?.preliminary)
    return "初裁可能受临时措施期限和后续裁定影响，请核对入境日。";
  return "公告日不能直接用作起征日。请核对 ITC 损害裁定公布日、临时措施空档及后续复审。";
}
