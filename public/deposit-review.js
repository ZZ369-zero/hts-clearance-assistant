import { depositTables } from "./deposit-tables.js?v=20261231-9";

const names = new Map([
  ["Thermoformed Molded Fiber Products","热成型模塑纤维制品"],
  ["Overhead Door Counterbalance Torsion Springs","上滑门平衡扭簧"],
  ["Slag Pots","渣罐"],
  ["Methylene Diphenyl Diisocyanate","二苯基甲烷二异氰酸酯（MDI）"],
  ["Hard Empty Capsules","空心硬胶囊"],
  ["Float Glass Products","浮法玻璃制品"],
  ["Activated Carbon","活性炭"],
  ["Fiberglass Door Panels","玻璃纤维门板"],
  ["Hardwood and Decorative Plywood","硬木及装饰胶合板"],
  ["Lysine","赖氨酸"],
  ["Van-Type Trailers and Subassemblies Thereof","厢式挂车及其分总成"]
]);

export function depositProductName(record) {
  const table = depositTables[record?.case];
  return table && table.product === record.product ? names.get(record.product) || "" : "";
}

// These documents are review leads, not released rate tables. A different
// dated event must not inherit the reason recorded for an earlier notice.
const held = new Map([
  ["C-570-915",["2026-23940","2026-11-24","复审公告摘要与正文税率表不一致"]],
  ["C-570-229",["2026-24569","2026-12-04","终裁列出补贴率，仍需核对损害裁定、征税令及恢复收取指令"]]
]);
export const latestDepositSource = table=>table.followUp || table.amendment || table.source;

export function depositStage(table, ad) {
  return ({review:"行政复审终裁", preliminary:"初裁", final:"商务部终裁",
    order:ad ? "反倾销令" : "反补贴令"})[table.stage];
}

// Only pass the evidence key through /api/adcvd. Product matching must never
// supply a calculator rate. The UI looks up the pinned rows by this key.
export function depositReview(record, snapshot, reference) {
  const id = record?.case;
  const table = Object.hasOwn(depositTables,id) && depositTables[id];
  if (!table) {
    const hold = held.get(id);
    return hold && hold[0]===reference?.number && hold[1]===reference?.date
      ? {id,paused:hold[2],held:true,number:hold[0],date:hold[1]} : null;
  }
  const expected = latestDepositSource(table);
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
  return latestDepositSource(table).number === review.number ? table : null;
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
  const pending = [];
  for (const id of held.keys()) {
    const record = records.get(id);
    const review = depositReview(record,snapshot,referenceFor(record));
    if (review?.held) pending.push({id,reason:review.paused});
  }
  return {available,named,paused,pending};
}

export function depositContext(id) {
  if (id === "A-570-223")
    return "初裁于 2026-10-01 公布。11 月 2 日仅更正一组产销关系，保证金指令追溯至 2026-10-01。";
  if (id === "C-570-224")
    return "按本令，2026-11-28 至 12-06 为临时措施空档，12-07 恢复收取。更早的入境请查初裁及相关指令。";
  if (id === "A-570-904")
    return "2026-12-21 公布的复审结果按美元/公斤计收。附录 II 享单独率，附录 III 归入中国统一实体。此前已有单独率但本次未列名的出口商须核对原指令。";
  if (id === "A-570-186")
    return "下列两栏来自 2025 年终裁。2026 年征税令引用倾销幅度，终裁另列调整后保证金率，请按入境日核对 CBP 具体执行指令。";
  if (id === "A-570-220")
    return "后续公告推迟终裁并延长临时措施。表中为初裁记录，请核对入境日及新指令。";
  if (id === "C-570-221")
    return "后续紧急情形初裁涉及追溯。请核实入境日期、临时措施是否届满及 CBP 指令。";
  if (id === "A-570-228")
    return "这是商务部终裁表。须核对临时措施、损害裁定及后续征税令，不能仅凭终裁判断持续收取。";
  if (id === "A-570-200" || id === "A-570-227")
    return "公告明示保证金按表列倾销幅度收取。请复核入境日期、临时措施空档和后续指令。";
  if (["C-570-231","C-570-233","C-570-235","C-570-239"].includes(id))
    return "初裁要求分别核对生产商和出口商。两者均有单独税率且不同时取较高者，仅一方列名时按该方核查。";
  if (depositTables[id]?.stage==="preliminary")
    return "初裁可能受临时措施期限和后续裁定影响，请核对入境日。";
  return "公告日不能直接用作起征日。请核对 ITC 损害裁定公布日、临时措施空档及后续复审。";
}
