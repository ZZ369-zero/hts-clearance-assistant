import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addItaCases } from "../public/adcvd-scope.js";
import { noticeFor } from "../public/notice-hts.js";
import { pendingCodes } from "../public/source-health.js";
import { transferAlerts } from "../public/hts-transfers.js";
import { inspectSources } from "./source-integrity.js";
import { exclusionBulletins } from "./official-review.js";

const read = name=>JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url),"utf8"));
const manifest = read("manifest");
const checks = inspectSources(manifest);
const docket = {case:"A-570-247",noHts:true,codes:[],prefixes:[],
  notice:"https://www.federalregister.gov/documents/2026/12/10/2026-25120/example"};
const match = (code,entry=docket,local=[])=>addItaCases(code,local,{cases:[],withoutHts:[entry,entry]});
const hit = match("8716.80.5090");
assert.equal(hit.length,1);
assert.equal(hit[0].matchType,"notice");
assert.equal(hit[0].notice.stage,"立案");
assert.equal(hit[0].rate,undefined);
assert.deepEqual(match("8716805090",docket,hit),hit);
for (const code of ["87168050","8716805091","87168050900"]) assert.deepEqual(match(code),[]);
for (const patch of [{noHts:false},{case:"C-570-248"},{notice:42},{notice:docket.notice.replace("25120","25121")},
  {notice:docket.notice.replace(".gov/",".gov.example/")},{codes:["8716805010"]},{prefixes:["87168050"]}])
  assert.deepEqual(match("8716805090",{...docket,...patch}),[]);
const ptmeg = {...docket,case:"A-570-227",notice:"https://www.federalregister.gov/documents/2026/11/10/2026-22942/example"};
assert.deepEqual(noticeFor(ptmeg).unresolved,["3404915150"]);
assert.deepEqual(match("3404915150",ptmeg),[]);
assert.deepEqual(match("3404905150",ptmeg),[]);
assert.equal(match("3907290000",ptmeg).length,1);
const ita = read("ita-cases");
const shortOnly = {cases:[{case:"C-570-175",codes:[],prefixes:["87042301"],unparsedNumbers:["8704.10"]}]};
assert.equal(addItaCases("8704230190",[],shortOnly)[0].matchType,"prefix");
assert.deepEqual(addItaCases("8704100000",[],shortOnly),[]);
for (const row of checks.adcvdOfficial.withoutHts) {
  if (!row.notice) continue;
  for (const code of row.notice.codes) {
    const hits = addItaCases(code,[],ita).filter(r=>r.caseNumbers.includes(row.id));
    assert.equal(hits.length,1);
    assert.equal(hits[0].notice.url,row.notice.url);
  }
}
const ad = checks.adcvdLocal;
assert.equal(ad.categories.reduce((n,r)=>n+r.count,0),ad.unmatched.length);
assert.equal(new Set(ad.review.map(r=>r.code)).size,ad.unmatched.length);
const archive = read("annex-ii-official").comparison;
assert.equal(checks.section122.comparison.length,archive.added.length+archive.removed.length);
for (const r of checks.section122.comparison) assert.ok(r.total>=r.matched && r.matched>=r.conditional);

for (const id of ["section232","fdaFlags"]) {
  const audit = checks[id];
  assert.equal(pendingCodes(audit).length+audit.independent,audit.unmatched.length);
  for (const row of audit.review) for (const s of row.successors || []) {
    const alerts = transferAlerts(s.code,[{id,audit}]);
    assert.equal(alerts.some(a=>a.previous===row.code),!s.complete);
  }
}
// A recorded transfer alone cannot make a regulator flag apply or clear a warning.
const fake = read("fda-flags");
fake.codes["0811905200"] = [{flag:"FD4"}];
fake.codes["0811905210"] = [{flag:"FD4"}];
fake.codes["0811905290"] = [{flag:"FD1"}];
const fda = inspectSources(manifest,Date.now(),n=>n==="fda-flags"?fake:read(n)).fdaFlags;
const sources = [{id:"fdaFlags", audit:fda}];
assert.ok(pendingCodes(fda).includes("0811905200"));
assert.deepEqual(transferAlerts("0811905210",sources),[]);
assert.deepEqual(transferAlerts("0811905290",sources)[0].missing,["FD4"]);
assert.deepEqual(fake.codes["0811905290"],[{flag:"FD1"}]);

const base = {document_number:"2026-22925",title:"China exclusion extension",
  html_url:"https://www.federalregister.gov/documents/2026/11/10/2026-22925/example",publication_date:"2026-11-10"};
const candidate = {...base,document_number:"test",title:"China Section 301 exclusions"};
const mexico = {...base,document_number:"other",title:"Section 301 investigation of Mexico"};
assert.equal(exclusionBulletins({count:3,results:[base,candidate,mexico]}).length,1);
for (const data of [{count:1,results:[candidate]},{count:2,results:[base]},{count:2,results:[base,base]},{}])
  assert.throws(()=>exclusionBulletins(data));
console.log("Passed review checks for notice scope, duplicate cases, transfers, historical prefixes and USTR bulletin completeness.");
