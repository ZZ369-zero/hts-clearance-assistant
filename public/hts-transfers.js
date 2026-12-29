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
        matches.push({ ...transfer, id:source.id, source: source.name, missing:successor?.missing || [] });
      }
    }
  }
  return matches;
}
