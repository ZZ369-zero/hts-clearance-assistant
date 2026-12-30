// Read-only by default. Never write generated files or publish from this machine.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chapterIssues, inspectFeeds } from "./monitor-health.js";
import { htsFreshness } from "../public/source-health.js";

const run = promisify(execFile);
const repo = "ZZ369-zero/hts-clearance-assistant";
const workflow = "static-pages.yml";
const minute = 60000;
export const pagesURL = "https://zz369-zero.github.io/hts-clearance-assistant/data/manifest.json";
const chapterURL = "https://hts.usitc.gov/reststop/exportList?from=9900&to=9999&format=JSON&styles=false";
const releaseURL = "https://hts.usitc.gov/reststop/currentRelease";

async function gh(...args) {
  const { stdout } = await run(process.env.HTS_MONITOR_GH || "gh", args, {timeout: 25000, windowsHide: true,
    maxBuffer: 4 * 1024 * 1024, env: {...process.env, GH_PROMPT_DISABLED:"1"}});
  return stdout.trim();
}

async function json(url, timeout = 25000, request = fetch) {
  const response = await request(url, {signal:AbortSignal.timeout(timeout), cache:"no-store"});
  if (!response.ok) {
    const error = Error(new URL(url).hostname + " HTTP " + response.status);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

// The full index is ~29 MB uncompressed. Allow a slower download within the
// existing trial budget. Retry a transient transport error only, never bad JSON.
export async function publishedFile(name, request = fetch) {
  const url = new URL(name + ".json?check=" + Date.now(), pagesURL);
  if (name !== "hts-search-index") return json(url,25000,request);
  try {
    return await json(url,60000,request);
  } catch (error) {
    if (!(["TimeoutError","AbortError","TypeError"].includes(error.name) ||
          [502,503,504].includes(error.status))) throw error;
    return json(url,45000,request);
  }
}

export const live = {
  pages: () => json(pagesURL + "?check=" + Date.now()),
  official: () => json(releaseURL),
  chapter: () => json(chapterURL),
  file: name => publishedFile(name),
  main: async () => JSON.parse(await gh("api", "repos/" + repo + "/contents/public/data/manifest.json?ref=main",
    "-H", "Accept: application/vnd.github.raw+json")),
  runs: async () => JSON.parse(await gh("run","list","-R",repo,"--workflow",workflow,
    "--branch","main","--limit","50","--json","status,createdAt,updatedAt,event,databaseId,conclusion")),
  failedSteps: async id => {
    if (!Number.isSafeInteger(id)) throw Error("工作流编号无效");
    const {jobs} = JSON.parse(await gh("run","view",String(id),"-R",repo,"--json","jobs"));
    return jobs.flatMap(j=>j.steps || []).filter(s=>s.conclusion === "failure").map(s=>s.name);
  },
  dispatch: () => gh("workflow","run",workflow,"-R",repo,"--ref","main","-f","scope=hts","-f","auto_continue=false")
};

function validate(manifest, now) {
  const state = manifest?.sources?.find(s => s.id === "htsStatus")?.state;
  const stamps = [state?.lastCheckedAt, state?.lastSyncAt, manifest?.htsFetchedAt].map(Date.parse);
  if (!state || !["ok","warning","error"].includes(state.status) || !manifest.release?.name ||
      stamps.some(t => !Number.isFinite(t) || t > now + minute) || stamps[1] !== stamps[2]) {
    throw Error("缺少可信的 HTS 版本或检查时间，暂停补抓");
  }
  return state;
}

export async function checkOnce({dispatch = false, io = live, now = Date.now()} = {}) {
  const [pages, release] = await Promise.all([io.pages(), io.official()]);
  const state = validate(pages,now);
  if (!release?.name || !release.description) throw Error("USITC 未返回可核对的版本");
  const age = htsFreshness(state,now);
  const changed = release.name !== pages.release.name || release.description !== pages.release.description;
  const feeds = inspectFeeds(pages,now);
  const chapter = feeds.find(f => f.id === "chapter99");
  if (chapter.level !== "alert") {
    const files = await Promise.all([io.file("chapter99"),io.file("chapters/99"),io.chapter()]);
    chapter.reasons.push(...chapterIssues(pages,...files));
    if (chapter.reasons.length) chapter.level = "alert";
  }
  const alerts = feeds.filter(f => f.level === "alert");
  const scope = ["htsStatus","chapter99","chinaTariffs301"];
  const htsIssue = alerts.some(f => scope.includes(f.id));
  const reason = [changed ? "官方与线上版本不一致" : age.text,
    ...alerts.map(f => f.id + " " + f.reasons.join("、"))].join(" · ");
  const result = (action, note) => ({action, reason, note, feeds, release:pages.release.name, official:release.name,
    checkedAt:state.lastCheckedAt, fullAt:pages.htsFetchedAt});
  if (!changed && age.level === "ok" && !htsIssue)
    return alerts.length ? result("hold","非 HTS 来源异常，需单独检查") : result("ok","无需补抓");
  const main = await io.main();
  const head = validate(main,now);
  const sameGroup = scope.every(id => {
    const get = m => m.sources.find(s => s.id === id)?.state;
    const a = get(main), b = get(pages);
    return a && b && a.lastCheckedAt === b.lastCheckedAt && a.lastSyncAt === b.lastSyncAt &&
      a.status === b.status && a.detail?.count === b.detail?.count &&
      main.integrity?.[id]?.invalid === pages.integrity?.[id]?.invalid;
  });
  if (!sameGroup || main.generatedAt !== pages.generatedAt || main.counts?.chapter99Rows !== pages.counts?.chapter99Rows || head.lastCheckedAt !== state.lastCheckedAt || head.lastSyncAt !== state.lastSyncAt ||
      head.status !== state.status || main.release.name !== pages.release.name)
    return result("hold","主分支与线上状态不同，先核查发布进度");
  const runs = await io.runs();
  if (!Array.isArray(runs) || !runs.length || runs.some(r => !Number.isFinite(Date.parse(r.updatedAt))))
    throw Error("未取得可信的工作流记录，暂停补抓");
  if (runs.some(r => r.status !== "completed")) return result("hold","已有任务执行或排队");
  if (runs.some(r => now - Date.parse(r.updatedAt) < 10 * minute))
    return result("hold","近十分钟有任务完成，等待发布生效");
  if (runs.some(r => r.event === "workflow_dispatch" && now - Date.parse(r.updatedAt) < 30 * minute))
    return result("hold","人工或补抓任务完成未满半小时");
  if (!dispatch) return result("preview","可补抓 HTS，仅检查模式未发起任务");
  return result("requested",await io.dispatch() || "已提交 HTS 任务，下一轮核对实际发布时间");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(a => !["--dispatch","--watch"].includes(a))) throw Error("支持 --watch 和 --dispatch");
  const watch = args.includes("--watch");
  let retryAfter = 0;
  do {
    try {
      const allow = args.includes("--dispatch") && Date.now() >= retryAfter;
      const result = await checkOnce({dispatch:allow});
      console.log(new Date().toISOString(),JSON.stringify(result));
      if (result.action === "requested") retryAfter = Date.now() + 30 * minute;
      if (!watch && !["ok","requested"].includes(result.action)) process.exitCode = 2;
    } catch (error) {
      if (!watch) throw error;
      console.error(new Date().toISOString(),error.message);
      retryAfter = Date.now() + 10 * minute;
    }
    if (watch) await delay(24 * 60 * minute);
  } while (watch);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(error => {console.error(error.message); process.exitCode = 1;});
