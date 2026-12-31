import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chapterIssues, intervals } from "./monitor-health.js";
import { reviewUstrPeriod } from "../public/ustr-301-exclusion-engine.js";
import { instructions } from "../public/cbp-instructions.js";
import { checkPublished, checkDeadlines, changes, rates, verifySnapshot } from "./monitor-snapshot.js";
import { cycle, duration, period, due } from "./monitor-cycle.js";
import { dueScopes } from "./due-sources.js";
import { stats, report } from "./monitor-report.js";

const read = n=>JSON.parse(readFileSync(new URL("../public/data/"+n+".json",import.meta.url)));
const m = read("manifest"), start = Date.parse(m.generatedAt);
const at = n=>new Date(start - n*60000).toISOString();
assert.deepEqual(m.sources.map(s=>s.id).sort(),Object.keys(intervals).sort());
assert.equal(period,86400000);
const schedule = readFileSync(new URL("../.github/workflows/static-pages.yml",import.meta.url),"utf8");
const review = readFileSync(new URL("../.github/workflows/monitor-pages.yml",import.meta.url),"utf8");
assert.deepEqual(schedule.match(/- cron: .*/g),['- cron: "17 0,12 * * *"']);
assert.deepEqual(review.match(/- cron: .*/g),['- cron: "47 6 * * *"']);
assert.match(review,/workflow_run:/);
const gate = schedule.indexOf("run: npm run check:preflight");
assert.ok(gate > schedule.indexOf("run: npm run check:ustr-exclusions") &&
  gate < schedule.indexOf("name: Commit refreshed data") && gate < schedule.indexOf("name: Deploy to GitHub Pages"));
assert.ok(Object.values(intervals).every(v=>v===720 || v===1440));
assert.equal(intervals.section122,1440);
assert.equal(intervals.cotton,1440);
for (const source of m.sources) {
  Object.assign(source.state,{lastCheckedAt:at(1),lastSyncAt:at(1),status:"ok"});
  for (const key of ["retainedPreviousRules","retainedPreviousRows","retainedPreviousEntries"])
    delete source.state.detail[key];
}
m.htsFetchedAt = at(1);
m.failedSources = [];
const baseScopes = ["hts","policyRules","forcedLabor301","forcedLaborExemptions","section232","adcvd","epaFlags","fdaFlags","translations"];
assert.deepEqual(dueScopes(m,start+period/2),baseScopes);
assert.deepEqual(dueScopes(m,start+period),[...baseScopes,"cotton","section122"]);
const chapter = read("chapter99"), copy = read("chapters/99");
const changed = structuredClone(copy);
changed.value[7].general = "test";
assert.match(chapterIssues(m,chapter,changed,chapter.value).join(),/文件不一致/);
assert.match(chapterIssues(m,chapter,copy,changed.value).join(),/USITC/);
assert.throws(()=>chapterIssues(m,chapter,copy,[]));
const baseline = rates(read);
const after = rates(n=>n==="chapter99"?changed:read(n));
assert.equal(changes(baseline,after).length,1);
assert.equal(changes({a:1,b:2},{b:2,c:1}).length,2);
assert.ok(verifySnapshot({...m,counts:{...m.counts,adcvdRows:0}},read,start).some(s=>s.includes("adcvdRows")));

const completed = {databaseId:100,status:"completed",createdAt:at(12),updatedAt:at(10),conclusion:"success"};
const io = {pages:async()=>m,main:async()=>structuredClone(m),official:async()=>m.release,
  runs:async()=>[completed],dispatch:()=>assert.fail("trial wrote to workflow")};
const test = (extra={},previous={},n=0,problems={})=>cycle({now:start+n*5*60000,io:{...io,...extra},
  previous,verify:async()=>({problems})});
const first = await test();
assert.deepEqual(first.state.alerts,{});
assert.equal(first.state.verifiedRun,100);
assert.equal(first.event.deep,true);
assert.equal((await test({},first.state,1)).event.chapter,false);
assert.equal((await test({},first.state,6)).event.chapter,false);
assert.equal((await test({},first.state,288)).event.deep,true);
const issue = await test({runs:async()=>[{...completed,databaseId:101}]},first.state,1,{chapterContent:"bad"});
assert.equal(issue.event.deep,true);
assert.deepEqual(issue.event.opened,["chapterContent"]);
assert.equal(issue.state.verifiedRun,100);
const outage = await test({pages:async()=>{throw Error("offline");}},issue.state,2);
assert.equal(outage.event.failedProbe,true);
assert.ok(outage.state.alerts.chapterContent);
assert.deepEqual(outage.event.closed,[]);
const fixed = await test({runs:async()=>[{...completed,databaseId:101}]},outage.state,3);
assert.deepEqual(fixed.state.alerts,{});
assert.equal(fixed.state.verifiedRun,101);
const mismatch = {main:async()=>({...m,generatedAt:at(2)})};
const held = await test(mismatch);
assert.equal(held.event.waiting,true);
assert.equal(held.state.verifiedAt,undefined);
const lag = await test(mismatch,held.state,2);
assert.ok(lag.state.alerts.publish);
assert.equal((await test({},lag.state,3)).state.verifiedRun,100);
const failure = await test({runs:async()=>[{...completed,conclusion:"failure"}],
  failedSteps:async()=>["Deploy to GitHub Pages"]});
assert.match(failure.state.alerts["workflow-failed"],/Deploy/);
assert.equal(failure.state.verifiedRun,undefined);
assert.equal(due(start,start),true);
assert.equal(due(start,start+1,0),false);
assert.equal(due(start,start+duration-1),true);
assert.equal(due(start,start+duration),false);
assert.equal(due(start,start+period-1,0),false);
assert.equal(due(start,start+period,0),true);
assert.equal(stats(start,start+period/2,[first.event,issue.event],{}).completed,1);
const events = [first.event,issue.event,fixed.event].map((e,i)=>({...e,now:start+[0,1,3][i]*period}));
const reviews = {falsePositive:[events[1].now+"/chapterContent"],missed:["test"]};
assert.deepEqual(stats(start,start+period*3,events,reviews),{planned:4,completed:3,missing:1,read:3,
  incidents:1,falsePositive:1,confirmed:0,missed:1});
assert.equal(stats(start,start+duration+1,[],{}).planned,7);
assert.doesNotMatch(report({start},{alerts:{test:"<script>"}},events,reviews,start),/<script>/);
console.log("Passed read-only trial, data drift, file copies, deployment, recovery and seven-day boundary tests.");

for (const yml of [schedule,review]) {
  assert.match(yml,/node-version: "24"/);
  assert.doesNotMatch(yml,/actions\/(checkout|setup-node|setup-python|deploy-pages)@v[1-4]\b/);
}
const notices = read("source-review");
const heading = chapter.value.find(r=>r.htsno==="9903.88.70");
assert.ok(heading);
const record = time => ({...notices,checks:{ustr301:{checkedAt:new Date(time).toISOString(),count:1,notices:[]}}});
for (const [stamp,label] of [["2027-01-03T05:00:00Z","距截止 6 天"],["2027-01-10T04:59:59Z","今天截止"],["2027-01-10T05:00:00Z","未自动续期"]]) {
  const time = Date.parse(stamp);
  const result = checkDeadlines(record(time),chapter,time);
  assert.deepEqual(result.problems,[]);
  assert.ok(result.reminder.includes(label));
}
for (const [date,stage] of [["01","upcoming"],["02","week"],["06","urgent"],["08","tomorrow"],["09","today"],["10","expired"]]) {
  const time=Date.parse("2027-01-"+date+"T05:00:00Z");
  assert.equal(reviewUstrPeriod(record(time),time).stage,stage);
}
for (const code of ["9903.88.69","9903.88.70"]) {
  const incomplete=structuredClone(record(start));
  delete incomplete.chapter99Periods[code];
  const result=checkDeadlines(incomplete,chapter,start);
  assert.equal(result.problems.length,1);
  assert.ok(result.problems[0].includes(code));
}
assert.match(checkDeadlines({...record(start),chapter99GeneratedAt:at(3)},chapter,start).problems.join(),/版本不一致/);
const reviewData = record(start);
reviewData.checks.section232 = {...notices.checks.section232,checkedAt:at(0)};
assert.match(schedule,/npm run monitor:cbp/);
assert.ok(schedule.indexOf("npm run monitor:cbp")<schedule.indexOf("name: Export static data"));
const verifiedAt=m.generatedAt.replace(/\.\d{3}Z$/,"Z");
const healthy={attemptedAt:verifiedAt,cases:Object.fromEntries(Object.entries(instructions).map(
  ([id,v])=>[id,{message:v.number,revision:v.revision,verifiedAt,status:"ok"}]))};
const dailyManifest=structuredClone(m);
dailyManifest.integrity.adcvdOfficial.deposits.cbp={attemptedAt:verifiedAt};
const daily = (file,watch=healthy)=>checkPublished({io:{chapter:async()=>chapter.value,
  file:async name=>name==="cbp-status"? watch : file(name)},manifest:dailyManifest,now:start,deep:false});
const inactive=structuredClone(healthy);
inactive.cases["A-570-016"].status="inactive";
assert.match((await daily(read,inactive)).problems.cbp,/A-570-016.*停用/);
const success=await daily(async n=>n==="source-review"?reviewData:read(n));
assert.deepEqual(success.problems,{});
for (const patch of [{checkedAt:at(840)},{release:"wrong"},{failedAt:at(0)},{byCode:{}}]) {
  const stale=structuredClone(reviewData);
  Object.assign(stale.checks.section232,patch);
  const faulty=await daily(n=>n==="source-review"?stale:read(n));
  assert.deepEqual(Object.keys(faulty.problems),["section232"]);
  assert.equal(faulty.reminder,success.reminder);
}
const broken=await daily(async n=>{ if(n==="source-review") throw Error("offline"); return read(n); });
assert.match(broken.problems.deadlineProbe,/offline/);
for (const patch of [{count:0},{checkedAt:at(-3)},{checkedAt:at(840)},{failedAt:at(0)},{notices:[{}]}]) {
  const data = record(start);
  Object.assign(data.checks.ustr301,patch);
  assert.ok(checkDeadlines(data,chapter,start).problems.length);
}
for (const value of [chapter.value.filter(r=>r!==heading),chapter.value.concat(heading),
    chapter.value.map(r=>r===heading?{...r,descriptionEn:"TBD"}:r)]) {
  assert.ok(checkDeadlines(reviewData,{value},start).problems.join().includes("9903.88.70"));
}
console.log("Verified 301 deadlines, missing and conflicting headings, delayed or failed notice checks.");
