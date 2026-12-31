// These are specific dated CBP notices, not a complete or live ACE tariff file.
export const flagGroups = {epaFlags:["EP3","EP5"], fdaFlags:["FD1","FD2","FD3","FD4"]};
export const listUrl = flag=>"https://syslp.customsinfo.com/Sections/ResearchTools/OGA/Download/"+flag+".xls";

export const flagNotices = [
  ["64812375","3dcf557","2025-04-21",[["","FD3","2702100000"]]],
  ["65047297","3e08b01","2025-05-15",[["FD3","FD1","0301110090 0511910010"]]],
  ["67032615","3fed627","2025-12-08",[["FD2","FD1","2941102000"]]],
  ["68290408","4120768","2026-04-08",[["FD3","FD2","3001900150"]]],
  ["69324417","421ce81","2026-07-23",[["FD2","FD1","2941500000"]]],
  ["69440938","42395aa","2026-08-04",[
    ["FD4","FD3","2103204020 2103909091"],["FD2","FD1","8419400010 8419400090"],["FD1","FD2","2941905030"]
  ]],
  // CBP lists the EPA programs but does not give the affected HTS numbers.
  ["65868872","3ed1448","2025-08-08",[]]
].map(([id,slug,date,groups])=>({id,date,groups,url:"https://content.govdelivery.com/accounts/USDHSCBP/bulletins/"+slug}));

// CSMS 68290408 covers both agencies, with exact HTS changes for FDA only.
const epaStatements = {
  "65868872":"EP3、EP5 类别说明，未公布对应的逐号清单",
  "68290408":"EP5 和 EP7 合计移除 8 个、增加 19 个标记，另增加 1 个 EP6。公告未逐号列明 EPA 变更。"
};
export function noticesFor(id) {
  if (id==="epaFlags") return flagNotices.filter(n=>epaStatements[n.id])
    .map(n=>({...n,groups:[],statement:epaStatements[n.id]})).sort((a,b)=>a.date.localeCompare(b.date));
  return id==="fdaFlags" ? flagNotices.filter(n=>n.groups.length) : [];
}

export function flagReviewIssue(id, review, snapshot, now=Date.now()) {
  if (!flagGroups[id]) return "";
  const ttl = 14*3600000;
  const age = now - Date.parse(review?.checkedAt);
  if (review?.failedAt || !Number.isFinite(age) || age < -60000 || age >= ttl) return "官方核查待更新";
  const fetched = Date.parse(snapshot?.generatedAt);
  if (!Number.isFinite(fetched) || now-fetched >= ttl || fetched > Math.min(now,Date.parse(review.checkedAt))+60000 ||
      snapshot.retainedPreviousRows ||
      review.sourceGeneratedAt !== snapshot.generatedAt || flagGroups[id].some(flag=>{
        const hash = snapshot.flags?.[flag]?.sha256;
        return !/^[a-f0-9]{64}$/.test(hash) || review.sourceHashes?.[flag]!==hash;
      })) return "源表版本待核";
  const notices = noticesFor(id);
  if (!Array.isArray(review.failedBulletins) || review.failedBulletins.length ||
      !Array.isArray(review.bulletinIds) || review.bulletinIds.length!==notices.length ||
      notices.some(n=>!review.bulletinIds.includes(n.id))) return "CBP 公告待核";
  if (!Array.isArray(review.samples)) return "公告标记待核";
  let count = 0;
  for (const n of notices) for (const [,flag,keys] of n.groups) {
    for (const code of keys.split(" ")) {
      count++;
      const sample = review.samples.find(s=>s?.id===n.id && s.code===code);
      const rows = snapshot.codes?.[code];
      if (sample?.flag!==flag || sample.status!=="agrees" || !Array.isArray(sample.listed) ||
          sample.listed.length!==1 || sample.listed[0]!==flag || !Array.isArray(rows) ||
          rows.length!==1 || rows[0]?.flag!==flag) return "公告标记待核 · "+code+" / "+flag;
    }
  }
  return count===review.samples.length ? "" : "公告标记待核";
}

export function checkedFlagNotice(snapshot, code, flag, review, now=Date.now()) {
  if (flagReviewIssue("fdaFlags",review,snapshot,now)) return null;
  return flagNotices.find(n=>n.groups.some(([,to,codes])=>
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
