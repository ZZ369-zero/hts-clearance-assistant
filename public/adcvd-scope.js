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
