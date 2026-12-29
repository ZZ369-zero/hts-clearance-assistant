import { noticeMatches } from "./notice-hts.js?v=20261230-1";
// ITA lists the old number under HTS Numbers and both successors in Scope of the Order.
// https://beta.trade.gov/adcvd?adcvdcase=A-570-899
// https://www.usitc.gov/tariff_affairs/documents/484%28f%29_committee_changes_for_january_1_2025-final.pdf#page=13
const artistCanvas = {
  htsCode: "3921.19.00.00",
  htsDigits: "3921190000",
  htsAliases: ["3921190010", "3921190090"],
  htsAliasNote: "2025 年起，原 3921.19.0000 拆分为 3921.19.0010 和 3921.19.0090。",
  category: "纺织品",
  productZh: "中国原产的部分艺术画布",
  productEn: "Certain Artist Canvas",
  caseNumbers: ["A-570-899"],
  orderTypes: ["AD"],
  reason: "请核对是否为经打底或涂层处理、供绘画或印刷的紧密织造画布。描图布等有明确排除规定，适用范围以美国商务部书面描述为准。"
};

// Keep the split together so a parent HTS query returns a single case.
// Both CSV imports and retained snapshots may already contain these records.
export function withAdCvdScopeUpdates(entries) {
  const codes = [artistCanvas.htsDigits, ...artistCanvas.htsAliases];
  const otherEntries = entries.filter(entry => !(
    entry.caseNumbers?.length === 1 && entry.caseNumbers[0] === "A-570-899" &&
    codes.includes(entry.htsDigits)
  ));
  return [...otherEntries, artistCanvas];
}

// Eight-digit listings prompt a scope check, never a ten-digit match.
export function addItaCases(input, local, snapshot) {
  const digits = String(input).replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits) || !Array.isArray(snapshot?.cases)) return local;
  const seen = new Set(local.flatMap(row => row.caseNumbers || []));
  const additions = [];
  for (const record of snapshot.cases) {
    const id = record.case;
    if (!/^[AC]-570-\d{3}$/.test(id) || seen.has(id)) continue;
    const exact = record.codes.includes(digits);
    if (!exact && !record.prefixes?.includes(digits.slice(0, 8))) continue;
    seen.add(id);
    const key = exact ? digits : digits.slice(0, 8);
    const code = key.replace(/^(\d{4})(\d{2})(\d+)$/, "$1.$2.$3");
    additions.push({
      htsCode: code, htsDigits: key, matchedHts: code, matchedHtsDigits: key,
      matchType: exact ? "exact" : "prefix", matchLength: key.length, productZh: "", productEn: record.product,
      caseNumbers: [id], orderTypes: [id.startsWith("A") ? "AD" : "CVD"],
      itaCheckedAt: record.checkedAt, retained: Boolean(record.retained),
      reason: (exact ? "美国商务部 ITA 案件页列有该税号。" : "仅命中 ITA 八位子目，未核实具体十位税号。") + "须按案令状态、原产地和书面商品范围复核，不自动加税。"
    });
  }
  return [...local, ...additions, ...noticeMatches(digits, snapshot, seen)];
}
