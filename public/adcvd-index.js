import { scopeEvidence } from "./adcvd-evidence.js?v=20261230-4";

const chinaCase = /^[AC]-570-\d{3}$/;

// Rebuild from each ITA snapshot. Never mix a previous CSV's aliases into
// official evidence or expand eight-digit leads into ten-digit entries.
export function buildItaIndex(snapshot, active = null) {
  const exact = new Map(), prefixes = new Map(), scope = new Map();
  const add = (map, code, row) => {
    if (active && !active.has(code)) return;
    if (!map.has(code)) map.set(code, new Map());
    map.get(code).set(row.case, row);
  };
  for (const row of snapshot?.cases || []) {
    if (!chinaCase.test(row.case)) continue;
    for (const code of row.codes || []) if (/^\d{10}$/.test(code)) add(exact,code,row);
    for (const code of row.prefixes || []) if (/^\d{8}$/.test(code)) add(prefixes,code,row);
    for (const code of row.scope?.references || []) {
      if (/^\d{10}$/.test(code) && scopeEvidence(row,code)) add(scope,code,row);
    }
  }
  function lookup(code) {
    if (!/^\d{10}$/.test(code) || (active && !active.has(code))) return [];
    const rows = new Map([...(exact.get(code) || []), ...(scope.get(code) || []),
      ...(prefixes.get(code.slice(0,8)) || [])]);
    return [...rows.values()];
  }
  return {exact, prefixes, scope, lookup};
}

// Only independent, current evidence for the SAME case may close a code link.
// Exclusions, unverified references and retained pages cannot close a review.
export function reviewLegacyCodes(audit, snapshot, active, entries) {
  const index = buildItaIndex(snapshot,active);
  const primary = new Map();
  for (const row of entries) {
    if (!primary.has(row.htsDigits)) primary.set(row.htsDigits,new Set());
    for (const id of row.caseNumbers || []) primary.get(row.htsDigits).add(id);
  }
  const coverage = {checkedAt:snapshot.checkedAt, codes:index.exact.size, links:0, additional:0,
    retained:0, prefixLinks:0, scopeLinks:0};
  for (const [code,rows] of index.exact) for (const [id,record] of rows) {
    coverage.links++;
    if (record.retained) coverage.retained++;
    else if (!primary.get(code)?.has(id)) coverage.additional++;
  }
  for (const rows of index.prefixes.values()) coverage.prefixLinks += rows.size;
  for (const rows of index.scope.values()) coverage.scopeLinks += rows.size;
  audit.itaIndex = coverage;
  const seen = new Set(), ambiguous = new Set();
  for (const record of snapshot.cases || []) {
    if (seen.has(record.case)) ambiguous.add(record.case);
    seen.add(record.case);
  }
  for (const row of audit.review) {
    // Rechecking an updated catalog must not retain an earlier success.
    delete row.independent;
    delete row.successors;
    if (!row.transfer) continue;
    row.successors = row.transfer.current.map(code=>{
      const current = row.cases.filter(id=>{
        const record = index.exact.get(code)?.get(id) || index.scope.get(code)?.get(id);
        if (!record || record.retained || snapshot.discoveryError || snapshot.failed?.[id] ||
            ambiguous.has(id) || !/^\d{10}$/.test(code) || !active.has(code)) return false;
        return scopeEvidence(record,code)?.type !== "exclusion";
      });
      const missing = row.cases.filter(id=>!current.includes(id));
      return {code,current,missing,complete:current.length>0 && !missing.length};
    });
    row.independent = !row.transfer.caution && row.successors.length>0 && row.successors.every(s=>s.complete);
  }
  audit.independent = audit.review.filter(r=>r.independent).length;
  audit.summary += " · ITA 现行十位号 " + coverage.codes + " 个，关联 " + coverage.links +
    " 条，其中 " + coverage.additional + " 条未在基础表按同案同号单列" +
    (coverage.retained ? "，沿用旧记录 " + coverage.retained + " 条" : "");
}

// Allow one source to fail without turning that failure into a negative search.
export function caseSources(local, ita) {
  const localUnavailable = !Array.isArray(local?.entries) || !local.entries.length;
  const itaUnavailable = !Array.isArray(ita?.cases) || !ita.cases.length;
  if (localUnavailable && itaUnavailable) throw Error("双反基础表和 ITA 案件库均不可用");
  const warning = localUnavailable ? "基础表不可用，仅列 ITA 案件和已核公告。" :
    itaUnavailable ? "ITA 案件库不可用，仅列基础表线索。" : "";
  return {localUnavailable,itaUnavailable,warning};
}
