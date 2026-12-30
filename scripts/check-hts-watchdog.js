import assert from "node:assert/strict";
import { checkOnce, publishedFile } from "./hts-watchdog.js";

const now = Date.parse("2026-12-30T00:00:00Z");
const ago = minutes => new Date(now - minutes * 60000).toISOString();
const release = {name:"release-A",description:"revision A"};
import { readFileSync } from "node:fs";
import { inspectFeeds, inspectRuns, intervals } from "./monitor-health.js";
const base = JSON.parse(readFileSync(new URL("../public/data/manifest.json",import.meta.url)));
const chapter = JSON.parse(readFileSync(new URL("../public/data/chapter99.json",import.meta.url)));
const sample = (minutes, status="ok") => {
  const m = structuredClone(base);
  m.release = release;
  m.htsFetchedAt = ago(Math.max(120,minutes));
  m.failedSources = [];
  for (const s of m.sources) Object.assign(s.state, {
    lastCheckedAt:ago(s.id==="htsStatus"?minutes:5),
    lastSyncAt:ago(s.id==="htsStatus"?Math.max(120,minutes):5),status:s.id==="htsStatus"?status:"ok"
  });
  return m;
};
const done = {event:"schedule",status:"completed",updatedAt:ago(55)};
let dispatches = 0;
const io = {
  file:async()=>chapter, chapter:async()=>chapter.value,
  pages:async()=>sample(840), official:async()=>release, main:async()=>sample(840),
  runs:async()=>[done], dispatch:async()=>{dispatches++;return "test";}
};
const act = overrides => checkOnce({now,dispatch:true,io:{...io,...overrides}}).then(x=>x.action);
assert.equal((await checkOnce({now,io})).action,"preview");
assert.equal(await act({pages:async()=>sample(839)}),"ok");
assert.equal(await act({main:async()=>sample(8)}),"hold");
for (const run of [{...done,status:"queued"},{...done,status:"in_progress"},{...done,updatedAt:ago(4)},
    {...done,event:"workflow_dispatch",updatedAt:ago(25)}])
  assert.equal(await act({runs:async()=>[run]}),"hold");
await assert.rejects(act({runs:async()=>[]}));
await assert.rejects(act({pages:async()=>sample(-10)}));
await assert.rejects(act({official:async()=>null}));
await assert.rejects(act({pages:async()=>{throw Error("offline");}}));
assert.equal(dispatches,0);
assert.equal(await act({}),"requested");
assert.equal(await act({pages:async()=>sample(14),main:async()=>sample(14),official:async()=>({...release,name:"release-B"})}),"requested");
assert.equal(await act({pages:async()=>sample(14,"error"),main:async()=>sample(14,"error")}),"requested");
assert.equal(dispatches,3);
const isolated = sample(5);
const ch = isolated.sources.find(s=>s.id==="chapter99");
ch.state.status="error";
const broken = {pages:async()=>isolated,main:async()=>isolated};
const preview = await checkOnce({now,io:{...io,...broken}});
assert.equal(preview.action,"preview");
assert.match(preview.reason,/chapter99/);
assert.equal(preview.feeds.find(s=>s.id==="htsStatus").level,"ok");
assert.equal(await act(broken),"requested");
assert.equal(await act({pages:broken.pages,main:async()=>sample(5)}),"hold");
const mutated = structuredClone(chapter);
mutated.value.find(row=>row.htsno === "9903.88.03").general = "fixture";
const content = await checkOnce({now,io:{...io,pages:async()=>sample(5),main:async()=>sample(5),
  chapter:async()=>mutated.value}});
assert.equal(content.action,"preview");
assert.match(content.reason,/9903\.88\.03/);
await assert.rejects(act({chapter:async()=>[]}));
for (const id of Object.keys(intervals)) {
  const m=sample(5);
  const state=m.sources.find(s=>s.id===id).state;
  const alert=()=>inspectFeeds(m,now).find(s=>s.id===id).level==="alert";
  state.status="error";assert(alert(),id);
  state.status="ok";state.lastCheckedAt=ago(intervals[id]+120);assert(alert(),id);
  state.lastCheckedAt=ago(5);m.integrity[id].invalid=1;assert(alert(),id);
  m.integrity[id].invalid=0;state.detail.count=0;assert(alert(),id);
  m.sources=m.sources.filter(s=>s.id!==id);assert(alert(),id);
}
assert.equal(inspectRuns([{...done,createdAt:ago(65),status:"in_progress"}],now)[0].id,"workflow-stalled");
assert.equal(inspectRuns([{...done,createdAt:ago(65),conclusion:"failure"}],now)[0].id,"workflow-failed");
console.log("Passed independent Chapter 99, 14-source health, workflow stall and dispatch guard tests.");

let attempts=0;
const largeIndex=await publishedFile("hts-search-index",async()=>{
  if (++attempts===1) throw new DOMException("timeout","TimeoutError");
  return Response.json({count:30000});
});
assert.equal(attempts,2);
assert.equal(largeIndex.count,30000);
for(const [status,limit] of [[404,1],[502,2],[200,1]]) {
  attempts=0;
  await assert.rejects(publishedFile("hts-search-index",async()=>{attempts++;return new Response("bad",{status});}));
  assert.equal(attempts,limit);
}
