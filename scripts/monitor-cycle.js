import { isDeepStrictEqual } from "node:util";
import { inspectFeeds, inspectRuns } from "./monitor-health.js";

const minute = 60000;
export const period = 24 * 60 * minute;
export const duration = 7 * 86400000;
export const slot = (start,now) => Math.floor((now - start)/period);

export function due(start,now,lastSlot=-1) {
  return now >= start && now < start+duration && slot(start,now) > lastSlot;
}

// A failed probe cannot confirm recovery. Keep the last known problem until
// the corresponding check has actually succeeded.
export async function cycle({io, now, previous={}, verify}) {
  const alerts = {};
  const keep = id => { if (previous.alerts?.[id]) alerts[id] = previous.alerts[id]; };
  const read = async (key,fn) => {
    try { return await fn(); }
    catch (e) { alerts[key] = String(e.message).slice(0,300); }
  };
  const [pages,main,release,runs] = await Promise.all([
    read("pagesProbe",async()=>{
      const m = await io.pages();
      if (!m?.release?.name || !Number.isFinite(Date.parse(m.generatedAt)) || !Array.isArray(m.sources))
        throw Error("正式站清单不完整");
      return m;
    }),
    read("mainProbe",async()=>{
      const m = await io.main();
      if (!m?.release?.name || !Number.isFinite(Date.parse(m.generatedAt))) throw Error("主分支清单不完整");
      return m;
    }),
    read("officialProbe",async()=>{
      const r = await io.official();
      if (!r?.name || !r.description) throw Error("USITC 版本不可核对");
      return r;
    }),
    read("actionsProbe",async()=>{
      const list = await io.runs();
      for (const issue of inspectRuns(list,now)) alerts[issue.id] = issue.text;
      return list;
    })
  ]);
  const feeds = pages && await read("feedsProbe",()=>inspectFeeds(pages,now));
  if (feeds) {
    for (const f of feeds.filter(f=>f.level==="alert")) alerts["feed-"+f.id] = f.reasons.join("、");
    const hts = feeds.find(f=>f.id==="htsStatus");
    if (hts.syncedAt !== pages.htsFetchedAt || pages.chapters?.length !== 98 ||
        !pages.chapters.some(row=>row[0] === "99")) alerts.structure = "HTS 目录或全量更新时间不符";
  } else {
    for (const id of Object.keys(previous.alerts||{})) if (id.startsWith("feed-") || id==="structure") keep(id);
  }
  if (release && pages) {
    if (release.name !== pages.release.name || release.description !== pages.release.description)
      alerts.release = "USITC " + release.name + " 与正式站 " + pages.release.name + " 不一致";
  } else keep("release");

  const completed = runs?.filter(r=>r.status==="completed").sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  const latest = completed?.[0];
  const success = completed?.find(r=>r.conclusion==="success");
  if (!runs) { keep("workflow-stalled"); keep("workflow-failed"); }
  if (latest && latest.conclusion !== "success") {
    const steps = await read("stepsProbe",()=>io.failedSteps(latest.databaseId));
    if (steps?.length) alerts["workflow-failed"] += " · " + steps.join("、");
  }
  const same = pages && main && isDeepStrictEqual(pages,main);
  let mismatchSince = previous.mismatchSince;
  if (same) mismatchSince = null;
  else if (pages && main) {
    mismatchSince ??= now;
    if (now - mismatchSince >= 10*minute) alerts.publish = "主分支与正式站清单持续不同，核查 Pages 部署";
  } else keep("publish");

  const version = pages && pages.generatedAt + "/" + (success?.databaseId ?? "unknown");
  const state = {alerts, mismatchSince, lastDeep:previous.lastDeep, lastChapter:previous.lastChapter,
    version:previous.version, verifiedAt:previous.verifiedAt, verifiedRun:previous.verifiedRun,
    reminder:previous.reminder, content:{...previous.content}};
  const deep = Boolean(pages && (state.version !== version || (same && previous.mismatchSince != null) || !state.lastDeep ||
    now-state.lastDeep >= period || Object.keys(state.content).some(id=>id!=="rates")));
  const chapter = Boolean(pages && (deep || !state.lastChapter || now-state.lastChapter >= period));
  let rateDiff;
  if (chapter) {
    const result = await read("verificationProbe",()=>verify(pages,deep));
    if (result) {
      const {problems} = result;
      rateDiff = result.rateDiff;
      if (!problems.deepProbe && !problems.deadlineProbe) state.reminder = result.reminder;
      if (!problems.chapterProbe) {
        delete state.content.chapterProbe;
        delete state.content.chapterContent;
        state.lastChapter = now;
      }
      if (deep && !problems.deepProbe) {
        for (const id of Object.keys(state.content)) if (!id.startsWith("chapter")) delete state.content[id];
        state.lastDeep = now;
        state.version = version;
      }
      Object.assign(state.content, problems);
    } else keep("verificationProbe");
  } else keep("verificationProbe");
  Object.assign(alerts,state.content);
  const waiting = !same || !success || runs?.some(r=>r.status!=="completed") || state.version !== version;
  if (!waiting && !Object.keys(alerts).length && deep) {
    state.verifiedRun = success.databaseId;
    state.verifiedAt = now;
  }
  const opened = Object.keys(alerts).filter(id=>!previous.alerts?.[id]);
  const closed = Object.keys(previous.alerts||{}).filter(id=>!alerts[id]);
  const event = {now, alerts, opened, closed, waiting, chapter, deep, run:latest?.databaseId,
    generatedAt:pages?.generatedAt, release:pages?.release?.name, official:release?.name,
    failedProbe:Object.keys(alerts).some(id=>id.endsWith("Probe")),
    feeds:feeds?.map(f=>[f.id,f.level,f.count]), verifiedRun:state.verifiedRun};
  return {state, event, feeds, rateDiff};
}
