// These are specific dated CBP notices, not a complete or live ACE tariff file.
export const flagGroups = {epaFlags:["EP3","EP5"], fdaFlags:["FD1","FD2","FD3","FD4"]};
export const listUrl = flag=>"https://syslp.customsinfo.com/Sections/ResearchTools/OGA/Download/"+flag+".xls";

export const flagNotices = [
  ["64812375","3dcf557","2025-04-21",[["","FD3","2702100000"]]],
  ["67032615","3fed627","2025-12-08",[["FD2","FD1","2941102000"]]],
  ["68290408","4120768","2026-04-08",[["FD3","FD2","3001900150"]]],
  ["69324417","421ce81","2026-07-23",[["FD2","FD1","2941500000"]]],
  ["69440938","42395aa","2026-08-04",[
    ["FD4","FD3","2103204020 2103909091"],["FD2","FD1","8419400010 8419400090"],["FD1","FD2","2941905030"]
  ]],
  // CBP lists the EPA programs but does not give the affected HTS numbers.
  ["65868872","3ed1448","2025-08-08",[]]
].map(([id,slug,date,groups])=>({id,date,groups,url:"https://content.govdelivery.com/accounts/USDHSCBP/bulletins/"+slug}));

export function flagReviewIssue(id, review, generatedAt, now=Date.now()) {
  if (!flagGroups[id]) return "";
  const age = now - Date.parse(review?.checkedAt);
  if (review?.failedAt || !Number.isFinite(age) || age < -60000 || age >= 14*3600000) return "官方核查待更新";
  if (!generatedAt || review.sourceGeneratedAt !== generatedAt) return "源表版本待核";
  const notices = flagNotices.filter(n=>Boolean(n.groups.length)===(id==="fdaFlags"));
  if (review.failedBulletins?.length || notices.some(n=>!review.bulletinIds?.includes(n.id))) return "CBP 公告待核";
  for (const n of notices) for (const [,flag,keys] of n.groups) {
    if (keys.split(" ").some(code=>!review.samples?.some(s=>
      s.id===n.id && s.code===code && s.flag===flag && s.status==="agrees"))) return "公告标记待核";
  }
  return "";
}

export function checkedFlagNotice(snapshot, code, flag, review, now=Date.now()) {
  const age = now - Date.parse(review?.checkedAt);
  if (snapshot?.retainedPreviousRows || !Number.isFinite(age) || age < -60000 || age >= 14*3600000 ||
      review.failedAt || review.sourceGeneratedAt !== snapshot?.generatedAt) return null;
  if (!review.bulletinIds?.length) return null;
  const sample = review.samples?.find(s=>s.code===code && s.flag===flag && s.status==="agrees");
  if (!sample || !review.bulletinIds.includes(sample.id) || review.failedBulletins?.includes(sample.id)) return null;
  return flagNotices.find(n=>n.id===sample.id && n.groups.some(([,to,codes])=>
    to===flag && codes.split(" ").includes(code))) || null;
}

export function flagAudit(id, data, current, now=Date.now()) {
  const issues = [], lists = [];
  const entries = Object.entries(data.codes || {});
  const expected = flagGroups[id];
  let total = 0;
  for (const [code,rows] of entries) {
    const digits = /^(?!00)\d{10}$/.test(code) || id==="fdaFlags" && /^98\d{6}$/.test(code);
    if (!digits || !Array.isArray(rows) || !rows.length || (id==="fdaFlags" && rows.length!==1) ||
        rows.some(r=>!r || !expected.includes(r.flag)) ||
        new Set(rows.map(r=>r.flag)).size!==rows.length) issues.push(code);
  }
  for (const flag of expected) {
    const meta = data.flags?.[flag];
    const codes = entries.filter(([,rows])=>Array.isArray(rows) && rows.some(r=>r?.flag===flag)).map(([key])=>key);
    const stamp = Date.parse(meta?.datasetDate);
    if (!Number.isFinite(stamp) || stamp > now || new Date(stamp).toISOString().slice(0,10)!==meta.datasetDate ||
        meta.sourceUrl!==listUrl(flag) || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
        codes.length!==meta.count || !codes.length) issues.push(flag);
    total += codes.length;
    const active = codes.filter(code=>current.has(code)), broad = active.filter(c=>c.length===8).length;
    lists.push({flag,date:meta?.datasetDate,count:codes.length,exact:active.length-broad,broad,
      missing:codes.length-active.length});
  }
  if (total!==data.count || data.uniqueCodeCount!==entries.length || Object.keys(data.flags||{}).length!==expected.length)
    issues.push("totals");
  return {lists,issues};
}

export function validateFlagRefresh(id, data, previous, now=Date.now()) {
  const {issues} = flagAudit(id,data,new Set(),now);
  if (issues.length) throw Error("Invalid flag workbook: "+issues.slice(0,4).join(", "));
  for (const flag of flagGroups[id]) {
    const before = previous?.flags?.[flag], after = data.flags[flag];
    if (!before) continue;
    if (after.datasetDate < before.datasetDate || after.count < before.count * 0.8)
      throw Error("Source date rolled back or over 20% of rows lost for "+flag);
  }
}
