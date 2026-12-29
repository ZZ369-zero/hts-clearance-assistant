import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { refreshGroup } from "./sync-isolation.js";
import { needsFullCheck, sameMapping, fullCheckMs } from "./hts-refresh.js";
import { sourceHealth, htsFreshness } from "../public/source-health.js";
import { transferAlerts } from "../public/hts-transfers.js";
import { addItaCases } from "../public/adcvd-scope.js";
import { parseForcedLabor301Rules } from "./policy-rule-monitor.js";

const dir = await mkdtemp(join(tmpdir(), "hts-simulate-"));
let attempts = 0;
const server = createServer((req, res) => {
  if (req.url === "/api/status?refresh=1") {
    attempts++;
    res.writeHead(503).end('{"error":"USITC test outage"}');
  } else res.end('{"chapters":[]}');
});
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  for (const file of ["public", "scripts", "package.json"])
    await cp(new URL("../" + file, import.meta.url), join(dir, file), {recursive:true});
  const data = join(dir, "public", "data");
  const read = async file => JSON.parse(await readFile(join(data, file + ".json"),"utf8"));
  const before = await read("manifest");
  const fixture = structuredClone(before);
  const ids = ["htsStatus","chapter99","chinaTariffs301"];
  for (const id of ids) {
    fixture.sources.find(s=>s.id===id).state.status = "ok";
    fixture.integrity[id] = {invalid:0,unmatched:[],differences:[]};
  }
  const time = Date.parse(fixture.htsFetchedAt);
  const status = {release:fixture.release};
  assert.equal(needsFullCheck(fixture, status, fixture.chapters, time+1),false);
  assert.equal(needsFullCheck(fixture, status, fixture.chapters, time+fullCheckMs),true);
  assert.equal(needsFullCheck(fixture, {release:{...fixture.release,name:"new"}}, fixture.chapters, time+1),true);
  assert.equal(needsFullCheck(fixture, status, fixture.chapters.slice(0,-1), time+1),true);
  fixture.sources.find(s=>s.id==="chapter99").state.status = "error";
  assert.equal(needsFullCheck(fixture, status, fixture.chapters,time+1),true);
  const map = {entries:["1"],byHts:{1:["2"]}};
  assert(sameMapping(map,structuredClone(map)));
  assert(!sameMapping(map,{...map,byHts:{1:["3"]}}));
  assert(!sameMapping(map,{...map,retainedPreviousRows:true}));
  const freshness = {lastCheckedAt:fixture.htsFetchedAt,lastSyncAt:fixture.htsFetchedAt};
  for (const [minutes,level] of [[45,"ok"],[720,"ok"],[839,"ok"],[840,"warning"],[1439,"warning"],[1440,"error"]]) {
    assert.equal(htsFreshness(freshness,time+minutes*60000).level,level);
  }
  assert.equal(htsFreshness({...freshness,status:"error"},time).level,"error");
  const chapter = await readFile(join(data, "chapters", "99.json"));
  await promisify(execFile)(process.execPath, ["scripts/export-static-data.js", "--scope", "hts,translations"], {
    cwd:dir, timeout:90000, env:{...process.env, STATIC_EXPORT_BASE_URL:"http://127.0.0.1:" + server.address().port}
  });
  const after = await read("manifest");
  assert.equal(attempts,2);
  assert.equal(after.htsFetchedAt,before.htsFetchedAt);
  assert.deepEqual(await readFile(join(data, "chapters", "99.json")), chapter);
  for (const id of ["htsStatus","chapter99","chinaTariffs301"]) {
    const s = after.sources.find(x=>x.id === id);
    assert.equal(sourceHealth(s).issue,"更新失败");
    assert.equal(s.intervalMinutes,720);
    assert.equal(s.state.lastSyncAt,before.sources.find(x=>x.id===id).state.lastSyncAt);
  }
  assert.equal(after.sources.find(s=>s.id==="translations").state.lastCheckedAt,after.generatedAt);
  const error = await refreshGroup({root:data, files:["chapters"], manifest:after, retries:0,
    async refresh(m) {
      m.htsFetchedAt = "broken";
      await writeFile(join(data, "chapters", "99.json"), "broken");
    }, validate(){throw Error("test partial write");}
  });
  assert.equal(error.message,"test partial write");
  assert.deepEqual(await readFile(join(data, "chapters", "99.json")), chapter);
  assert.equal(after.htsFetchedAt,before.htsFetchedAt);
  const sources = [{id:"section232",audit:{unmatched:["8708295160"]}}];
  assert.equal(transferAlerts("8708295150",sources).length,1);
  assert.equal(transferAlerts("8708295110",sources).length,0);
  const ita = {cases:[{case:"A-570-803",codes:[],prefixes:["82013000"]}]};
  assert.equal(addItaCases("8201300010",[],ita)[0].matchType,"prefix");
  assert.equal(addItaCases("8201300100",[],ita).length,0);
  const example = "9903.05.38: Except for products described in headings 9903.05.85-9903.05.92, articles the product of X will not be assessed an additional duty. " +
    "9903.05.44: Except for products described in headings 9903.05.85-9903.05.92, articles the product of India will be assessed an additional ad valorem rate of duty of 10%";
  assert.deepEqual(parseForcedLabor301Rules(example).map(r=>r.code),["9903.05.44"]);
  console.log("Passed HTS failure isolation, rollback, freshness, transfer, origin and ITA checks.");
} finally {
  server.close();
  await rm(dir, {recursive:true,force:true});
}
