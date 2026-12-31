// One read-only pass on a fresh Actions runner. It never writes to the checkout.
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { live } from "./hts-watchdog.js";
import { cycle } from "./monitor-cycle.js";
import { checkPublished, prepareRuntime, rates } from "./monitor-snapshot.js";

const {pages, main, official, chapter, file, runs, failedSteps} = live;
const io = {pages, main, official, chapter, file, runs, failedSteps};
const runtime = mkdtempSync(join(tmpdir(),"hts-readonly-"));
const full = process.env.GITHUB_EVENT_NAME !== "schedule";
const data = name => JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url)));
const printable = value => String(value).replace(/[\r\n<>|\x60]/g," ").slice(0,420);

try {
  if (full) prepareRuntime(runtime);
  const baseline = full ? rates(data) : null;
  let result;
  for (let attempt=0;attempt<3;attempt++) {
    const now = Date.now();
    const verify = manifest => checkPublished({io,manifest,now,runtime,baseline,deep:full});
    result = await cycle({io,now,verify});
    const event = result.event;
    // Give Pages time to serve the new snapshot, and retry transient outages.
    if ((!event.waiting && !event.failedProbe) || attempt === 2) break;
    await delay(30000);
  }
  const {event, feeds, state} = result;
  const issues = {...event.alerts};
  if (state.reminder) console.log("::warning::" + printable(state.reminder));
  if (state.mismatchSince != null) issues.publish = "主分支与 Pages 数据清单未对齐";
  if (process.env.DEPLOY_RESULT && process.env.DEPLOY_RESULT !== "success")
    issues.deployment = "触发本次复验的部署结果为 " + process.env.DEPLOY_RESULT;
  const summary = ["## HTS 正式站只读检查", "",
    full ? "发布后核验 · 数据完整性、税率变化及页面计算回放" : "定时核验 · 14 项状态、CBP 指令、工作流、USITC 第 99 章、301 期限及 232 换号依据",
    "", "线上版本 " + printable(event.release) + " · 清单 " + printable(event.generatedAt),
    "", "| 数据源 | 状态 | 记录数 | 说明 |","|---|---|---:|---|"];
  for (const f of feeds || []) summary.push("| "+f.id+" | "+f.level+" | "+printable(f.count)+
    " | "+printable([...f.reasons,...f.notes].join(" · "))+" |");
  summary.push("");
  if (state.reminder) summary.push(printable(state.reminder));
  if (event.waiting) summary.push("发布尚未确认，或有另一项工作流仍在运行。");
  for (const [id,text] of Object.entries(issues)) summary.push("- "+printable(id)+" · "+printable(text));
  if (!Object.keys(issues).length && !event.waiting) summary.push("核对通过，待核提示保留。");
  const out = summary.join("\n")+"\n";
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,out);
  console.log(out);
  if (Object.keys(issues).length) process.exitCode=1;
} finally {
  rmSync(runtime,{recursive:true,force:true});
}
