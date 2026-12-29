// Published data is refreshed twice daily, with a two-hour scheduling allowance.
export const feedMinutes = Object.freeze({
  htsStatus:720, chapter99:720, chinaTariffs301:720, policyRules:720, forcedLabor301:720,
  forcedLaborExemptions:720, section122:1440, section232:720, cotton:1440,
  adcvdOfficial:720, adcvdLocal:720, epaFlags:720, fdaFlags:720, translations:720
});
export const graceMinutes = 120;

// Checks may be more recent than the last complete download. Never infer a
// successful check from a translation job or a failed refresh attempt.
export function htsFreshness(state, now = Date.now()) {
  const checked = Date.parse(state?.lastCheckedAt || state?.lastSyncAt);
  const full = Date.parse(state?.lastSyncAt);
  if (state?.status === "error") return {level:"error", text:"税表更新失败，沿用上次数据"};
  if (![checked, full].every(Number.isFinite) || Math.max(checked,full) > now + 60000)
    return {level:"warning", text:"税表检查时间待核"};
  const age = Math.max(0,Math.floor((now - checked) / 60000));
  const since = age < 60 ? age + " 分钟" : Math.floor(age / 60) + " 小时 " + age % 60 + " 分钟";
  const oldest = Math.max(age,(now - full) / 60000);
  const level = oldest >= 1440 ? "error" :
    oldest >= feedMinutes.htsStatus + graceMinutes ? "warning" : "ok";
  const mode = state.detail?.checkMode === "unchanged" ? "版本未变" : "全量更新";
  const hint = level === "error" ? "长时间未更新，请核对 USITC" : level === "warning" ? "已延迟" : mode;
  return {level, text:"HTS " + since + "前检查 · " + hint};
}

export function pendingCodes(audit) {
  const aligned = new Set((audit?.review || []).filter(r=>r.independent).map(r=>r.code));
  return (audit?.unmatched || []).filter(code=>!aligned.has(code));
}

// Inspect what was published, separately from whether the last job completed.
export function sourceHealth(source, now = Date.now()) {
  const { id, state = {} } = source;
  const detail = state.detail || {};
  const notes = [];
  const audit = source.audit || {};
  if (audit.warning) notes.push(audit.warning);
  if (audit.invalid) notes.push(audit.invalid + " 项数据校验失败");
  const pending = pendingCodes(audit);
  if (pending.length) notes.push(pending.length + " 个编码仍需核对");
  if (detail.count === 0) notes.push("数据为空");
  if (state.nextSyncAt && !Number.isFinite(Date.parse(state.nextSyncAt))) notes.push("下次检查日期无效");
  if (detail.datasetDates && Object.values(detail.datasetDates).some(value => !Number.isFinite(Date.parse(value)))) notes.push("源表日期缺失或无效");
  const end = Date.parse(audit.through);
  const ended = Number.isFinite(end) && end <= now;
  if (ended) notes.push("原措施已截止，仅供历史复核");
  if (source.checkFailed) notes.push("最近一次官方比对失败");
  if (source.reviewIssue) notes.push(source.reviewIssue);
  const retained = detail.retainedPreviousRows || detail.retainedPreviousEntries || detail.retainedPreviousRules;
  const status = state.status || "pending";
  const grace = source.intervalMinutes === feedMinutes[id] && feedMinutes[id] ? graceMinutes * 60000 : 0;
  const expired = Date.parse(state.nextSyncAt) + grace < now;
  if (status === "error" || status === "warning") notes.push(state.message || "来源需复核");
  if (retained) notes.push("本次沿用上次可用数据");
  if (expired && status !== "running") notes.push("已超过预计检查时间");
  if (id === "adcvdLocal") notes.push("本地案件库与已核实的补充项，未全量同步官方案件");
  if (id === "section122") notes.push("计税表沿用本地历史版本，官方附件另行比对");
  if (id === "translations" && detail.pendingDescriptions > 0) notes.push(detail.pendingDescriptions + " 个词条缺中文");
  if (id === "translations" && detail.failedThisRun > 0) notes.push("部分译文未通过或待重试");

  const version = id === "adcvdLocal" ? detail.updatedAt :
    detail.datasetDates ? [...new Set(Object.values(detail.datasetDates).filter(Boolean))].sort().join(" / ") :
    detail.generatedAt || detail.fetchedAt;
  const versionText = version && version.includes("T") ? version.slice(0, 10) : version;
  if (version && !detail.datasetDates && (!Number.isFinite(Date.parse(version)) || Date.parse(version) > now + 86400000)) notes.push("数据日期异常");
  if (status === "ok" && detail.count != null && !version) notes.push("未提供版本日期");
  const issue = status === "error" ? "更新失败" : audit.invalid || detail.count === 0 ? "数据异常" :
    ended ? "已截止" : retained ? "沿用旧版" : source.checkFailed ? "官方比对失败" :
    expired && status !== "running" ? "检查超时" : source.reviewIssue ? source.reviewIssue :
    audit.differences?.length ? "规则差异" :
    id === "translations" && (detail.failedThisRun || detail.pendingDescriptions) ? "译文待补" :
    id === "policyRules" && audit.warning ? (audit.notices?.length ? "公告待核" : "来源待核") :
    pending.length ? (audit.review?.length && audit.review.every(r => r.transfer) ? "换号待核" : "编码待核") :
    id === "adcvdOfficial" && audit.warning ? "案件待核" :
    ["epaFlags","fdaFlags"].includes(id) && audit.warning ? "第三方数据" : "";
  return {
    issue,
    status: status === "error" || audit.invalid || detail.count === 0 ? "error" : ended ? "expired" :
      status === "ok" && notes.length ? "warning" : status,
    notes: [...new Set(notes)].join(" · "),
    version: versionText || "",
    label: id === "adcvdLocal" ? "基础表日期" : detail.datasetDates ? "源表日期" :
      id === "section122" ? "清单生成日" : "数据获取日（UTC）"
  };
}
