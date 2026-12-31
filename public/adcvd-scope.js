import { caseGuidance } from "./adcvd-guidance.js?v=20270101-19";
import { buildItaIndex } from "./adcvd-index.js?v=20261231-12";
import { latestReference, reviewedTruckCover } from "./case-review.js?v=20261231-14";
import { depositReview, depositProductName } from "./deposit-review.js?v=20261231-14";
import { noticeMatches } from "./notice-hts.js?v=20261230-4";
import { scopeEvidence } from "./adcvd-evidence.js?v=20261230-4";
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

// Ten-digit lookups merge by case number. Keep AD and CVD separate and show
// which evidence matched. No listed rate or automatic duty is inferred here.
const caseId = /^[AC]-570-\d{3}$/;
const order = id=>id.startsWith("A") ? "AD" : "CVD";
const formatCode = code=>code.replace(/^(\d{4})(\d{2})(\d+)$/, "$1.$2.$3");

export function addItaCases(input, local, snapshot) {
  const digits = String(input).replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits)) return local;
  const matches = new Map();
  const other = [];
  for (const entry of local) {
    const ids = entry.caseNumbers || [];
    if (!ids.length || !ids.every(id=>caseId.test(id))) { other.push(entry); continue; }
    for (const id of ids) {
      const prior = matches.get(id);
      if (prior && (prior.matchLength || 0) >= (entry.matchLength || 0)) continue;
      matches.set(id, {...entry, caseNumbers:[id], orderTypes:[order(id)]});
    }
  }
  for (const record of buildItaIndex(snapshot).lookup(digits)) {
    const id = record.case;
    const previous = matches.get(id);
    const scope = scopeEvidence(record, digits);
    const exact = record.codes?.includes(digits);
    const type = scope?.type || (exact ? "exact" : "prefix");
    const reason = scope?.reason || (exact ? "ITA 税号表列有该十位号。" : "仅命中 ITA 八位子目，未核实具体十位税号。");
    const key = type==="prefix" ? digits.slice(0,8) : digits;
    const code = formatCode(key);
    const canvas = id==="A-570-899" && previous?.htsDigits==="3921190000";
    const keepLocal = canvas || (type==="prefix" && previous?.matchLength > key.length);
    matches.set(id, {
      ...(keepLocal ? previous : {htsCode:code, htsDigits:key, matchedHts:code, matchedHtsDigits:key,
        matchType:type, matchLength:key.length}),
      productZh:previous?.productZh || depositProductName(record), productEn:record.product || previous?.productEn,
      caseNumbers:[id], orderTypes:[order(id)], evidence:type,
      itaCheckedAt:record.checkedAt, retained:Boolean(record.retained),
      reason:canvas ? previous.reason : reason + " 未自动计税。"
    });
  }
  for (const entry of noticeMatches(digits,snapshot,new Set())) {
    const id = entry.caseNumbers[0];
    matches.set(id,entry);
  }
  if (digits==="8708295150" && !snapshot?.discoveryError) {
    for (const record of [...(snapshot?.cases || []),...(snapshot?.withoutHts || [])]) {
      const lead = reviewedTruckCover(record);
      if (lead && !matches.has(record.case)) matches.set(record.case,lead);
    }
  }
  for (const record of [...(snapshot?.cases || []),...(snapshot?.withoutHts || [])]) {
    const match = matches.get(record.case);
    if (!match || match.evidence === "exclusion") continue;
    if (record.retained) match.retained = true;
    const review = depositReview(record,snapshot,latestReference(record));
    if (review) match.deposit = review;
  }
  // Guidance can describe an existing hit, never add an order or a rate.
  for (const [id,match] of matches) {
    if (match.evidence==="exclusion") continue;
    const guide = caseGuidance(id,digits,snapshot);
    if (guide) {
      match.guide = guide;
      match.reason = guide.text;
      if (match.matchType?.startsWith("alias")) match.htsAliasNote = "历史税号别名，须核对书面范围。";
    }
  }
  return [...matches.values(),...other];
}
