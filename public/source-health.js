// Inspect what was published, separately from whether the last job completed.
export function sourceHealth(source, now = Date.now()) {
  const { id, state = {} } = source;
  const detail = state.detail || {};
  const notes = [];
  const audit = source.audit || {};
  if (audit.warning) notes.push(audit.warning);
  if (audit.invalid) notes.push(audit.invalid + " 项数据校验失败");
  if (audit.unmatched?.length) notes.push(audit.unmatched.length + " 个编码未直接对应当前 HTS");
  if (detail.count === 0) notes.push("数据为空");
  if (state.nextSyncAt && !Number.isFinite(Date.parse(state.nextSyncAt))) notes.push("下次检查日期无效");
  if (detail.datasetDates && Object.values(detail.datasetDates).some(value => !Number.isFinite(Date.parse(value)))) notes.push("源表日期缺失或无效");
  const end = Date.parse(audit.through);
  const ended = Number.isFinite(end) && end <= now;
  if (ended) notes.push("原措施已截止，仅供历史复核");
  if (source.checkFailed) notes.push("最近一次官方比对失败");
  const retained = detail.retainedPreviousRows || detail.retainedPreviousEntries || detail.retainedPreviousRules;
  const status = state.status || "pending";
  const expired = Date.parse(state.nextSyncAt) < now;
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
    expired && status !== "running" ? "检查超时" :
    audit.differences?.length ? "规则差异" :
    id === "translations" && (detail.failedThisRun || detail.pendingDescriptions) ? "译文待补" :
    id === "policyRules" && audit.warning ? (audit.notices?.length ? "公告待核" : "来源待核") :
    audit.unmatched?.length ? (audit.review?.every(r => r.transfer) ? "换号待核" : "编码待核") :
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
