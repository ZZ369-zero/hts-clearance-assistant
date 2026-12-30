// USITC statistical renumbering. Never treat a transfer as proof of agency or tariff coverage.
const july = "https://www.usitc.gov/tariff_affairs/documents/list_of_committee_changes_for_july_1_2026_final.pdf";
const feb = "https://www.usitc.gov/tariff_affairs/documents/list_of_committee_changes_for_january-1-2026-and-february-1-2026.pdf";
const jan = "https://www.usitc.gov/tariff_affairs/documents/484_f_committee_changes_for_january_1_2025_final.pdf";
export const transfers = [
  ["8413919010","8413919015 8413919041",july],
  ["8413919055","8413919020 8413919044",july],
  ["8413919060","8413919029 8413919044",july],
  ["8413919096","8413919059 8413919099",july],
  ["8479899599","8479899510 8479899597",july],
  ["8479909596","8479909510 8479909591",july],
  ["8707100040","8707100030 8707100090",july],
  ["8708295160","8708295150 8708295190",july],
  ["1806310049","1806310055 1806310065",july],
  ["1806329000","1806329010 1806329090",july],
  ["0810904610","0810904675",jan],
  ["0811905200","0811905210 0811905290",feb],
  ["3004909284","3004909271",feb]
].map(([previous, codes, url]) => ({previous, current: codes.split(" "), url}));

// Historical statistical splits only. Always require a current selectable
// successor before offering navigation. Never select a product for the user.
const splits = {
  "8413919010":[52, "8413.30.90 项下的泵零件","同项泵的铜或铜合金零件（第 84 章统计注 4）"],
  "8413919055":[52, "液压动力泵的液力端体（Fluid end blocks）","液压动力泵的铜或铜合金零件（统计注 4）"],
  "8413919060":[52, "液压动力泵的其他零件","液压动力泵的铜或铜合金零件（统计注 4）"],
  "8413919096":[52, "其他铜或铜合金泵零件（统计注 4）","其他泵零件"],
  "8479899599":[61, "第 84 章统计注 7 所述的生物样本制备设备","该子目下的其他机器"],
  "8479909596":[61, "第 84 章统计注 7 所述设备的零件","该子目下的其他零件"],
  "8707100040":[69, "符合第 87 章统计注 2 的偏置转向及底板宽度条件的车身","其他车身"],
  "8708295160":[69, "货车货箱盖（Tonneau covers）","该子目下的其他车身零件"]
};
export function splitGuide(value) {
  const previous = String(value || "").replace(/[.\s]/g,"");
  if (!/^\d{10}$/.test(previous) || !Object.hasOwn(splits,previous)) return null;
  const transfer = transfers.find(t=>t.previous===previous);
  const [page,...labels] = splits[previous];
  return {previous, url:transfer.url+"#page="+page, page,
    options:transfer.current.map((code,i)=>({code, label:labels[i]}))};
}

// Read-only evidence for transferred numbers. Do not mix metal coverage and
// vehicle-use coverage, or infer a rate from a heading or a predecessor.
export const chapter99Pdf = "https://hts.usitc.gov/reststop/file?release=currentRelease&filename=Chapter%2099";
export const noteLabels = Object.freeze({
  "16(c)(vi)":"铝衍生品", "16(c)(vii)":"钢衍生品", "16(c)(ix)":"铝衍生品", "16(c)(x)":"钢衍生品",
  "33(g)":"乘用车及轻卡零件", "38(i)":"中重型车辆零件"
});

export function notePdf(release) {
  if (!/^\d{4}HTSRev\d+$/.test(release)) return null;
  return chapter99Pdf.replace("currentRelease", release);
}

export function transferEvidence(check, release, now = Date.now(), audit = null) {
  const age = now - Date.parse(check?.checkedAt);
  if (!notePdf(release) || check?.release !== release || check.url !== chapter99Pdf ||
      check.failedAt || !Number.isFinite(age) || !Number.isInteger(check.count) || check.count <= 0 ||
      age < -60000 || age >= 14*3600000 || !Object.keys(check.byCode || {}).length) return null;
  const evidence = { byCode:check.byCode, release };
  for (const code of audit?.unmatched || []) {
    // Omitting an entire old number must not silently clear its review.
    if (splitGuide(code) && !Object.hasOwn(check.byCode,code)) return null;
  }
  for (const {previous,current} of transfers) {
    if (!Object.hasOwn(check.byCode,previous)) continue;
    if (current.some(code=>!compareNoteCoverage(evidence,previous,code))) return null;
  }
  return evidence;
}

export function compareNoteCoverage(evidence, old, current) {
  const byCode = evidence?.byCode;
  if (!transfers.some(t=>t.previous===old && t.current.includes(current))) return null;
  if (!byCode || !Array.isArray(byCode[old]) || !Array.isArray(byCode[current])) return null;
  const valid = (item, digits) => item && Object.hasOwn(noteLabels,item.note)
    && Number.isInteger(item.page) && item.page > 0 && item.page < 5000
    && typeof item.number === "string" && /^\d{4}(?:\.\d{2}(?:\.\d{2}(?:\d{2})?)?)?$/.test(item.number)
    && digits.startsWith(item.number.replaceAll(".",""));
  if (![old,current].every(key=>byCode[key].every(item=>valid(item,key)))) return null;
  const present = byCode[current];
  const missing = byCode[old].filter(item=>!present.some(v=>v.note===item.note));
  return {present, missing, release:evidence.release};
}

export function transferAlerts(hts, sources) {
  const input = String(hts).replace(/\D/g, "");
  const matches = [];
  for (const source of sources || []) {
    if (!["section232","adcvdLocal","fdaFlags","epaFlags"].includes(source.id)) continue;
    for (const transfer of transfers) {
      if (transfer.current.includes(input) && source.audit?.unmatched?.includes(transfer.previous)) {
        const prior = source.audit.review?.find(r=>r.code===transfer.previous);
        const successor = prior?.successors?.find(s=>s.code===input);
        if (successor?.complete) continue;
        const coverage = source.id === "section232"
          ? compareNoteCoverage(source.audit.noteTables, transfer.previous, input) : null;
        matches.push({ ...transfer, id:source.id, source: source.name, missing:successor?.missing || [], coverage });
      }
    }
  }
  return matches;
}
