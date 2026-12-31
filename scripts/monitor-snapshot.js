import { isDeepStrictEqual, promisify } from "node:util";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chapterIssues, intervals } from "./monitor-health.js";
import { ustrPeriods, periodAgrees, reviewUstrPeriod } from "../public/ustr-301-exclusion-engine.js";
import { flagReviewIssue } from "../public/flag-evidence.js";
import { transferEvidence } from "../public/hts-transfers.js";
import { cbpSummary } from "../public/cbp-watch.js";
import { inspectSources } from "./source-integrity.js";

export function prepareRuntime(runtime) {
  const root = fileURLToPath(new URL("../",import.meta.url));
  mkdirSync(join(runtime,"public","data","chapters"),{recursive:true});
  mkdirSync(join(runtime,"scripts"),{recursive:true});
  const scripts = ["monitor-trial","monitor-cycle","monitor-report","monitor-snapshot",
    "hts-watchdog","monitor-health","source-integrity","note20g","policy-sentinel-check","check-ustr-301-ui"];
  const paths = ["package.json", ...scripts.map(s=>"scripts/"+s+".js"),
    ...readdirSync(join(root,"public")).filter(n=>n.endsWith(".js")).map(n=>"public/"+n)];
  for (const name of paths) copyFileSync(join(root,name),join(runtime,name));
}

const run = promisify(execFile);
const files = ["chapter99","chapters/99","hts-search-index","china-tariffs-301","policy-rules",
  "forced-labor-301","forced-labor-exemptions","annex-ii-official","section122-exclusions",
  "section232","section232-vehicle-parts","cotton","adcvd","ita-cases","cbp-status","epa-flags","fda-flags",
  "translations","source-review","chapters/03","chapters/30","chapters/38","chapters/39","chapters/44","chapters/73","chapters/76","chapters/82","chapters/84","chapters/85","chapters/87","chapters/95"];

export { files as replayFiles };

// Keep duplicate headings and all duty columns. Do not silently adopt a changed baseline.
export function rates(read) {
  const map = {};
  for (const file of ["chapter99", "hts-search-index"]) {
    for (const row of read(file).value) {
      if (!row.htsno) continue;
      const key = (file === "chapter99" ? "99 " : "HTS ") + row.htsno;
      (map[key] ??= []).push([row.general, row.special, row.other, row.additionalDuties,
        [...(row.additionalDutyCodes || [])].sort(), row.effectivePeriod]);
    }
  }
  return map;
}

export function changes(before, after) {
  const keys = new Set([...Object.keys(before),...Object.keys(after)]);
  const differences = [];
  for (const key of keys) {
    if (isDeepStrictEqual(before[key],after[key])) continue;
    differences.push({key, before:before[key] ?? null, after:after[key] ?? null});
  }
  return differences;
}

function cbpIssue(report) {
  return "CBP 指令预警 " + report.alerts.length + " 案 · " +
    report.alerts.slice(0,5).map(item=>item.id+" "+item.reason).join("、");
}

export function verifySnapshot(m, read, now) {
  const checks = inspectSources(m,now,read);
  const problems = [];
  for (const id of Object.keys(intervals)) {
    if (checks[id]?.invalid !== 0 || checks[id]?.differences?.length)
      problems.push(id + " 完整性异常");
  }
  const cars = read("section232-vehicle-parts").lists.reduce((n,v)=>n+v.codes.length,0);
  const counts = {
    chinaTariffs301Rows:read("china-tariffs-301").entries.length,
    section232Rows:read("section232").entries.length + cars,
    section232VehiclePartRows:cars, section122Rows:read("section122-exclusions").codes.length,
    policyRuleRows:read("policy-rules").rules.length, adcvdRows:read("adcvd").entries.length,
    forcedLabor301Rows:read("forced-labor-301").chapter99Rows.length,
    forcedLaborExemptionCodes:read("forced-labor-exemptions").statistics.exactExclusionCodes,
    epaFlagCodes:Object.keys(read("epa-flags").codes).length,
    fdaFlagCodes:Object.keys(read("fda-flags").codes).length,
    translations:Object.keys(read("translations").values).length, cottonRows:read("cotton").rows.length
  };
  for (const [key,count] of Object.entries(counts))
    if (!count || m.counts[key] !== count) problems.push(key + " 与发布清单不符");
  const ita = read("ita-cases");
  if (!ita.cases.length || ita.cases.length + (ita.withoutHts?.length || 0) !== ita.candidateCount ||
      [...ita.cases,...(ita.withoutHts || [])].some(c=>c.retained)) problems.push("ITA 案件抓取不完整或有旧记录");
  if (ita.discoveryError) problems.push("联邦公报双反新案发现失败");
  const report=checks.adcvdOfficial.deposits.cbp;
  if (report.alerts.length) problems.push(cbpIssue(report));
  if (report.attemptedAt!==m.integrity?.adcvdOfficial?.deposits?.cbp?.attemptedAt)
    problems.push("CBP 核查时间与发布清单不一致");
  const paused = checks.adcvdOfficial.deposits?.paused.filter(r=>!report.alerts.some(a=>a.id===r.id && a.blocked));
  if (paused?.length) problems.push("企业保证金表暂停引用 " + paused.map(item=>item.id).join("、"));
  if (checks.adcvdOfficial.scopeRows?.some(row=>row.type==="review"))
    problems.push("ITA 双反书面范围变化待核");
  const review = read("source-review");
  for (const id of ["adcvd","section122","epaFlags","fdaFlags"]) {
    const item = review.checks?.[id];
    if (!Number.isFinite(Date.parse(item?.checkedAt)) || item.failedAt && !(Date.parse(item.failedAt) < Date.parse(item.checkedAt)))
      problems.push(id + " 官方核对记录异常");
  }
  if (m.sources.find(s=>s.id==="chapter99")?.state?.detail?.fetchedAt !== read("chapter99").generatedAt)
    problems.push("第 99 章文件与清单版本不一致");
  problems.push(...checkDeadlines(review,read("chapter99"),now).problems);
  for (const [id,name] of [["epaFlags","epa-flags"],["fdaFlags","fda-flags"]]) {
    const issue = flagReviewIssue(id,review.checks?.[id],read(name),now);
    if (issue) problems.push(id+" "+issue);
    if (!isDeepStrictEqual(checks[id].flagLists,m.integrity?.[id]?.flagLists))
      problems.push(id+" 税号统计与源表不一致");
  }
  const issue232 = transferIssue(review, m, now, checks.section232);
  if (issue232) problems.push(issue232);
  return problems;
}

function transferIssue(review, manifest, now, audit=manifest.integrity?.section232) {
  return audit && transferEvidence(review?.checks?.section232, manifest.release?.name, now, audit)
    ? "" : "Section 232 第 99 章换号核查失败、版本不符或已过期";
}

export function checkDeadlines(review, chapter99, now) {
  const {issue,reminder,through} = reviewUstrPeriod(review,now);
  const problems = issue ? [issue] : [];
  if (!chapter99?.generatedAt || review?.chapter99GeneratedAt !== chapter99.generatedAt)
    problems.push("第 99 章与 301 核查记录版本不一致");
  const periods = ustrPeriods(chapter99?.value);
  for (const code of Object.keys(periods)) {
    if (!periodAgrees(periods,code))
      problems.push(code+" 第 99 章原文与核实期限不一致");
  }
  // The known expiry alone is not a data outage. A failed check, conflicting
  // heading or new candidate notice remains an alert, including after expiry.
  return {problems, reminder: reminder ? "301 排除 · "+through+"（美东） · "+reminder : ""};
}

// All executable code comes from the frozen local project. Pages supplies only JSON.
export async function checkPublished({io, manifest, now, runtime, baseline, deep}) {
  const contents = {manifest};
  const read = name => contents[name];
  const problems = {};
  let rateDiff;
  const fetchFiles = async names => {
    for (let i=0; i<names.length; i+=4) {
      await Promise.all(names.slice(i,i+4).map(async name => {
        try { contents[name] = await io.file(name); }
        catch (e) { throw Error(name + " 读取失败 " + e.message); }
      }));
    }
  };
  // Chapter 99 must remain observable even when a different file is missing.
  try {
    const [,official] = await Promise.all([fetchFiles(files.slice(0,2)),io.chapter()]);
    const issues = chapterIssues(manifest, read("chapter99"), read("chapters/99"), official);
    if (issues.length) problems.chapterContent = issues.join("、");
  } catch (e) { problems.chapterProbe = e.message; }
  let reminder;
  if (!deep) {
    try {
      const report=cbpSummary(await io.file("cbp-status"),now);
      if (report.alerts.length) problems.cbp=cbpIssue(report);
      if (report.attemptedAt!==manifest.integrity?.adcvdOfficial?.deposits?.cbp?.attemptedAt)
        problems.cbpVersion="CBP 核查时间与发布清单不一致";
    } catch (e) { problems.cbpProbe="CBP 状态读取失败 "+e.message; }
    try {
      const review = await io.file("source-review");
      const issue232 = transferIssue(review, manifest, now);
      if (issue232) problems.section232 = issue232;
      const status = checkDeadlines(review,read("chapter99"),now);
      if (status.problems.length) problems.deadline = status.problems.join("、");
      reminder = status.reminder;
    } catch (e) { problems.deadlineProbe = e.message; }
    return {problems,reminder};
  }
  try {
    await fetchFiles(files.slice(2));
    const end = await io.pages();
    if (!isDeepStrictEqual(end,manifest)) throw Error("核验期间正式站已换版，下轮重新核对");
    if (!contents.chapter99 || !contents["chapters/99"]) throw Error("第 99 章文件缺失");
    rateDiff = changes(baseline, rates(read));
    if (rateDiff.length) problems.rates = rateDiff.length + " 项税率、附加税映射或税号变化，含 " +
      rateDiff.slice(0,4).map(d=>d.key).join("、");
    const issues = verifySnapshot(manifest,read,now);
    reminder = checkDeadlines(read("source-review"),read("chapter99"),now).reminder;
    for (const name of files.filter(n=>n.startsWith("chapters/"))) {
      const chapter = read(name);
      if (!chapter.value?.length || chapter.value.length !== chapter.count || String(chapter.chapter) !== name.slice(-2))
        issues.push(name + " 章节数据不符");
    }
    if (issues.length) problems.snapshot = issues.join("、");
    for (const [name,data] of Object.entries(contents))
      writeFileSync(join(runtime,"public","data",name+".json"),JSON.stringify(data));
    for (const script of ["policy-sentinel-check","check-ustr-301-ui"]) {
      try {
        await run(process.execPath,[join("scripts",script+".js")],
          {timeout:40000,windowsHide:true,maxBuffer:4*1024*1024,cwd:runtime});
      } catch (e) {
        problems[script] = "线上数据回放失败 " + (e.stderr || e.message).slice(0,320);
      }
    }
  } catch (e) { problems.deepProbe = e.message; }
  return {problems,rateDiff,reminder};
}
