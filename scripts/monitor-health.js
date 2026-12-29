const minute = 60000;
export const intervals = Object.freeze({
  htsStatus:30, chapter99:30, chinaTariffs301:30, policyRules:30, forcedLabor301:30,
  forcedLaborExemptions:30, section122:1440, section232:60, cotton:1440,
  adcvdOfficial:360, adcvdLocal:360, epaFlags:720, fdaFlags:720, translations:360
});
const countFields = {chapter99:"chapter99Rows",chinaTariffs301:"chinaTariffs301Rows",
  policyRules:"policyRuleRows",forcedLabor301:"forcedLabor301Rows",
  forcedLaborExemptions:"forcedLaborExemptionCodes",section122:"section122Rows",
  section232:"section232Rows",cotton:"cottonRows",adcvdLocal:"adcvdRows",
  epaFlags:"epaFlagRows",fdaFlags:"fdaFlagRows",translations:"translations"};

export function inspectFeeds(m, now = Date.now()) {
  return Object.entries(intervals).map(([id,minutes]) => {
    const entries = m.sources?.filter(s => s.id === id) || [];
    const state = entries[0]?.state, audit = m.integrity?.[id];
    const reasons = [], notes = [];
    const failed = m.failedSources?.includes(id);
    const checked = Date.parse(state?.lastCheckedAt), synced = Date.parse(state?.lastSyncAt);
    const count = state?.detail?.count, expected = m.counts?.[countFields[id]];
    if (entries.length !== 1 || !state) reasons.push("缺失或重复来源");
    if (!audit || audit.invalid !== 0) reasons.push("缺少完整性记录或校验失败");
    if (!Number.isInteger(count) || count <= 0 || (countFields[id] && count !== expected))
      reasons.push("记录数异常");
    if (failed || !["ok","warning"].includes(state?.status)) reasons.push("更新未成功");
    if (![checked,synced].every(t=>Number.isFinite(t) && t <= now + minute))
      reasons.push("时间戳异常");
    if (now - checked >= (minutes + 15) * minute) reasons.push("超出检查时限");
    if (id === "htsStatus") {
      if (now - synced >= 390 * minute) reasons.push("全量更新超时");
    } else if (!["section122","adcvdLocal"].includes(id) && now - synced >= (minutes + 15) * minute)
      reasons.push("成功获取超时");
    if (state?.status === "warning") {
      if (["section122","adcvdLocal","translations"].includes(id)) notes.push(state.message || "待核");
      else reasons.push(state.message || "来源警告");
    }
    if (state?.detail?.retainedPreviousRules || state?.detail?.retainedPreviousRows ||
        (id !== "adcvdLocal" && state?.detail?.retainedPreviousEntries)) reasons.push("抓取回退");
    if (audit?.warning) notes.push(audit.warning);
    if (audit?.differences?.length) reasons.push("存在未解释的规则差异");
    if (audit?.unmatched?.length) notes.push(audit.unmatched.length+" 个编码待核");
    return {id, count, checkedAt:state?.lastCheckedAt, syncedAt:state?.lastSyncAt,
      level:reasons.length ? "alert" : notes.length ? "review" : "ok", reasons, notes};
  });
}

export function inspectRuns(runs, now) {
  const issues = [];
  if (!Array.isArray(runs) || !runs.length ||
      runs.some(r => !Number.isFinite(Date.parse(r.updatedAt)) || !Number.isFinite(Date.parse(r.createdAt))))
    throw Error("工作流记录不完整");
  for (const r of runs.filter(r => r.status !== "completed")) {
    const age = (now - Date.parse(r.createdAt)) / minute;
    const limit = r.status === "in_progress" ? 45 : 20;
    if (age >= limit) issues.push({id:"workflow-stalled", text:"工作流 " + r.databaseId +
      (r.status === "in_progress" ? " 运行" : " 等待") + Math.floor(age) + " 分钟，需检查"});
  }
  const latest = runs.filter(r=>r.status==="completed").sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt))[0];
  if (latest && latest.conclusion !== "success")
    issues.push({id:"workflow-failed",text:"最近工作流 " + latest.databaseId + " " + latest.conclusion});
  return issues;
}

const clean = value => String(value ?? "").replace(/<[^>]*>/g,"").replaceAll("&nbsp;"," ")
  .replaceAll("&amp;","&").replaceAll("&lt;","<").replaceAll("&gt;",">")
  .replace(/&#(x[\da-f]+|\d+);/gi, (_, x) => String.fromCodePoint(Number(x.replace(/^x/i,"0x"))))
  .replaceAll("Â¢","¢").replace(/\s+/g," ").trim();

export function chapterIssues(m, published, copy, official) {
  const rows = published?.value;
  if (!Array.isArray(rows) || !rows.length || rows.length !== m.counts?.chapter99Rows ||
      published.count !== rows.length || copy?.count !== rows.length)
    return ["第 99 章行数与发布清单不符"];
  const issues = [];
  if (JSON.stringify(rows) !== JSON.stringify(copy.value)) issues.push("第 99 章两个线上文件不一致");
  const headings = new Set(rows.map(r => r.htsno));
  for (const code of ["9903.88.03","9903.88.01","9903.88.69","9903.05.31","9903.82.09"]) {
    if (!headings.has(code)) issues.push("缺少重点税项 " + code);
  }
  if (!Array.isArray(official) || !official.length || !official.some(r => /^99/.test(r?.htsno)))
    throw Error("USITC 第 99 章响应无效");
  if (rows.length !== official.length) issues.push("与 USITC 第 99 章行数不符");
  const fields = ["htsno","description","general","special","other","effectivePeriod"];
  const diff = rows.findIndex((r,i) => fields.some(k => clean(official[i]?.[k]) !== clean(r[k])));
  if (diff !== -1) issues.push("USITC 第 99 章内容不同，首处 " + (rows[diff].htsno || "第 " + (diff+1) + " 行"));
  return issues;
}
