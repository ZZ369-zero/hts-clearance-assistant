import { buildItaIndex, caseSources, reviewLegacyCodes } from "../public/adcvd-index.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { caseGuidance } from "../public/adcvd-guidance.js";
import { addItaCases } from "../public/adcvd-scope.js";
import { scopeEvidence, scopeAudit } from "../public/adcvd-evidence.js";
import { noticeFor, dispositionFor } from "../public/notice-hts.js";
import { pendingCodes } from "../public/source-health.js";
import { caseTransfers, splitGuide, transferAlerts, review232Transfers, transferEvidence, compareNoteCoverage, noteLabels, notePdf, chapter99Pdf } from "../public/hts-transfers.js";
import { inspectSources } from "./source-integrity.js";
import { exclusionBulletins, section232Review } from "./official-review.js";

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
const ita = {...read("ita-cases"),cbpStatus:read("cbp-status")};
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
const paired = {cases:[
  {case:"A-570-211",product:"Plywood",codes:["4412100500"],prefixes:[]},
  {case:"C-570-212",product:"Plywood",codes:[],prefixes:["44121005"]}
]};
const localRows = [
  {htsDigits:"441210",matchLength:6,caseNumbers:["A-570-211","C-570-212"],productZh:"胶合板"},
  {htsDigits:"44121005",matchLength:8,caseNumbers:["A-570-211"],productZh:"胶合板"}
];
const merged = addItaCases("4412100500",localRows,paired);
assert.deepEqual(merged.map(x=>[x.caseNumbers[0],x.matchLength,x.orderTypes[0],x.evidence]),
  [["A-570-211",10,"AD","exact"],["C-570-212",8,"CVD","prefix"]]);
assert.equal(merged[0].productZh,"胶合板");
assert.equal(addItaCases("4412100500",localRows,null).length,2);
assert.equal(localRows[0].caseNumbers.length,2);
const air = {case:"C-570-233",codes:[],prefixes:[],noHts:true,
  notice:"https://www.federalregister.gov/documents/2026/10/01/2026-20165/example"};
assert.equal(match("8414801615",air)[0].orderTypes[0],"CVD");
assert.equal(match("8414801615",{...air,notice:air.notice.replace("20165","20166")}).length,0);
const dated = {...air,case:"A-570-240",notice:"https://www.federalregister.gov/documents/2026/09/22/2026-19374/example"};
assert.match(match("8412210015",dated)[0].notice.url,/2026-18706/);
assert.match(match("8412210015",dated)[0].notice.followUp,/2026-19374/);
const archived = {...air,case:"C-570-226",notice:"https://www.federalregister.gov/documents/2026/03/31/2026-06128/example"};
assert.match(dispositionFor(archived).title,/撤回/);
assert.equal(dispositionFor({...archived,notice:air.notice}),null);
assert.equal(noticeFor(archived),null);
const nail = {case:"A-570-909",codes:[],scope:{digest:"056e6a432f84aa5f91e84afa1517c473be403a31ee898b26d256fb57f6e5d1f6",references:["7317001000"]}};
assert.equal(scopeEvidence(nail,"7317001000").type,"exclusion");
assert.equal(scopeEvidence(nail,"7317001001"),null);
const changed = {...nail,scope:{...nail.scope,digest:"0".repeat(64)}};
assert.equal(scopeEvidence(changed,"7317001000"),null);
assert.equal(scopeAudit([changed],new Set(["7317001000"]))[0].type,"review");
assert.equal(addItaCases("7317001000",[],{cases:[changed]}).length,0);
assert.equal(addItaCases("7317001000",[],{cases:[nail]})[0].rate,undefined);
for(const row of checks.adcvdOfficial.scopeRows) {
  if (!["scope","exclusion"].includes(row.type)) continue;
  const hits = addItaCases(row.code,[],ita).filter(x=>x.caseNumbers.includes(row.id));
  assert.equal(hits.length,1);
  assert.equal(hits[0].evidence,row.type);
  assert.equal(hits[0].rate,undefined);
}

// Historical aliases may explain an existing hit. They never generate a
// case, merge AD with CVD, or introduce a deposit value.
const petIds=["A-570-024","C-570-025"];
const resinRow = read("adcvd").entries.find(r=>r.htsDigits==="3907600030");
for (const code of ["3907610010","3907610050","3907690010","3907690050"]) {
  const cases=addItaCases(code,[{...resinRow,matchType:"alias-exact",matchLength:10}],ita);
  const resin=cases.filter(r=>petIds.includes(r.caseNumbers[0]));
  assert.deepEqual(resin.map(row=>row.caseNumbers[0]).sort(),petIds);
  for (const row of resin) {
    assert.equal(row.rate,undefined);
    assert.equal(row.deposit,undefined);
    if (row.guide.status==="原文待核") continue;
    assert.ok(row.guide.url.endsWith(row.orderTypes[0]==="AD" ? "/2022-07863.htm" : "/2022-07721.htm"));
    assert.match(row.guide.text,/0\.70 至 0\.88 dL\/g/);
    assert.equal(row.guide.text.includes("脚注 18"),code.startsWith("390769"));
  }
}
const oldResin=ita.cases.find(r=>r.case==="A-570-024");
const onlyHistorical={cases:[{...oldResin,codes:["3907600030"]}]};
assert.deepEqual(addItaCases("3907690010",[],onlyHistorical),[]);
assert.equal(caseGuidance("A-570-024","3907690099",ita),null);
assert.equal(caseGuidance("A-570-882","2818102010",ita),null);
for (const snap of [null, {...onlyHistorical,discoveryError:"failed"}, {...onlyHistorical,withoutHts:[oldResin]},
  {cases:[oldResin,oldResin]}, {cases:[{...oldResin,retained:true}]},
  {cases:[{...oldResin,scope:{digest:"different"}}]}, {...onlyHistorical,failed:{"A-570-024":true}}]) {
  const guide=caseGuidance("A-570-024","3907610010",snap);
  assert.equal(guide.status,"原文待核");
  assert.doesNotMatch(guide.text,/0\.70|50%/);
}
const ad = checks.adcvdLocal;
assert.equal(ad.categories.reduce((n,r)=>n+r.count,0),ad.unmatched.length);
assert.equal(new Set(ad.review.map(r=>r.code)).size,ad.unmatched.length);
assert.equal(pendingCodes(ad).length+ad.independent,ad.unmatched.length);
const active = new Set(["44121005","4412100500","4412100501","7317001000"]);
const indexed = buildItaIndex(paired,active);
assert.deepEqual(indexed.lookup("4412100501").map(x=>x.case),["C-570-212"]);
assert.deepEqual(indexed.lookup("4412100599"),[]);
assert.deepEqual(indexed.lookup("44121005"),[]);
assert.equal(indexed.exact.get("4412100500").size,1);
assert.throws(()=>caseSources({entries:[]},{cases:[]}),/均不可用/);
function linked(cases,ids=["A-570-211"],code="4412100500",patch={}) {
  const row={cases:ids,transfer:{current:[code]}};
  const audit={review:[row],summary:""};
  reviewLegacyCodes(audit,{cases,...patch},active,localRows);
  return row.independent;
}
assert.ok(linked(paired.cases));
assert.ok(!linked(paired.cases,["A-570-211","C-570-212"]),"A prefix alone cannot confirm an exact successor");
assert.ok(!linked([{...paired.cases[0],retained:true}]));
assert.ok(!linked(paired.cases,undefined,undefined,{discoveryError:"offline"}));
assert.ok(!linked(paired.cases,undefined,"4412100501"));
assert.ok(!linked([nail],["A-570-909"],"7317001000"),"An exclusion cannot resolve a potential duty link");
assert.ok(ad.itaIndex.links >= ad.itaIndex.codes && ad.itaIndex.codes > 0);
const readableCodes=new Set(read("hts-search-index").value.map(r=>String(r.htsno).replace(/\D/g,"")));
assert.equal(ad.itaIndex.links,new Set(ita.cases.flatMap(r=>r.codes
  .filter(code=>readableCodes.has(code)).map(code=>r.case+"/"+code))).size);
// Transfer evidence is never an alias, an exoneration or a cash-deposit rate.
assert.equal(ad.routes.total+ad.routes.unresolved,ad.unmatched.length);
assert.equal(ad.routes.total,ad.independent+ad.routes.partial+ad.routes.missing);
assert.equal(new Set(caseTransfers.map(r=>r.previous)).size,caseTransfers.length);
assert.equal(splitGuide("9403901085").disputed,true);
assert.deepEqual(splitGuide("9403901085").options,[]);
assert.equal(splitGuide("94039010"),null);
for (const row of ad.review.filter(r=>r.transfer)) {
  const guide=splitGuide(row.code);
  assert.ok(guide?.url.startsWith("https://www.usitc.gov/"));
  assert.deepEqual(guide.options.map(o=>o.code),row.transfer.current);
  assert.equal(new Set(row.transfer.current).size,row.transfer.current.length);
  assert.ok(guide.options.every(o=>/^\d{10}$/.test(o.code) && readableCodes.has(o.code) && o.label));
  for (const s of row.successors) {
    assert.deepEqual([...s.current,...s.missing].sort(),[...row.cases].sort());
    const alerts=transferAlerts(s.code,[{id:"adcvdLocal",audit:ad}]);
    assert.equal(alerts.some(a=>a.previous===row.code),!!guide.caution || !s.complete);
    for (const id of s.current) {
      const record=ita.cases.find(r=>r.case===id);
      assert.ok(record && !record.retained && !ita.failed?.[id]);
      assert.ok(record.codes.includes(s.code) || scopeEvidence(record,s.code)?.type==="scope");
    }
  }
}
for (const [previous,expected] of [
  ["3907600030",["3907610010","3907610050","3907690010","3907690050"]],
  ["2818102000",["2818102010","2818102090"]],
  ["6804210000",["6804210010","6804210020","6804210030","6804210090"]],
  ["8202390000",["8202390010","8202390040","8202390070"]],
  ["0306.17.00.03",["0306170004","0306170017"]],["0306170040",["0306170041","0306170042"]],
  ["7306305025",["7306305026","7306305027"]],["7604293010",["7604293030","7604293060","7604293090"]],
  ["9403908041",["9403999040","9403999045"]],["9401905081",["9401999030","9401999040","9401999085"]],
  ["8708295060",["8708295150","8708295190"]],["8517700000",["8517710000","8517790000"]]
]) assert.deepEqual(splitGuide(previous).options.map(o=>o.code),expected);
assert.match(splitGuide("9401905081").caution,/重复旧号/);
assert.deepEqual(transferAlerts("7306305026",[{id:"section232",audit:ad}]),[]);
assert.deepEqual(transferAlerts("0306170004",[{id:"fdaFlags",audit:ad}]),[]);
assert.equal(linked([...paired.cases,paired.cases[0]]),false);
assert.equal(linked(paired.cases,undefined,undefined,{failed:{"A-570-211":"timeout"}}),false);
const pipeIds=["A-570-910","C-570-911"];
const freshPipe={case:pipeIds[1],codes:["7306305026","7306305027"]};
const pipeRow={code:"7306305025",cases:pipeIds,transfer:caseTransfers.find(t=>t.previous==="7306305025")};
const pipeAudit={review:[pipeRow],unmatched:[pipeRow.code],summary:""};
const pipeSnapshot={cases:[{case:pipeIds[0],codes:["7306305025"]},freshPipe]};
const pipeActive=new Set(freshPipe.codes);
reviewLegacyCodes(pipeAudit,pipeSnapshot,pipeActive,[]);
const partial=transferAlerts("7306305026",[{id:"adcvdLocal",audit:pipeAudit}])[0];
assert.deepEqual(partial.currentCases,["C-570-911"]);
assert.deepEqual(partial.missing,["A-570-910"]);
assert.deepEqual(addItaCases("7306305026",[],pipeSnapshot).flatMap(x=>x.caseNumbers),["C-570-911"]);
assert.deepEqual(pendingCodes(pipeAudit),["7306305025"]);
pipeSnapshot.cases[0].codes=freshPipe.codes;
reviewLegacyCodes(pipeAudit,pipeSnapshot,pipeActive,[]);
assert.equal(pipeAudit.independent,1);
pipeSnapshot.cases[1].retained=true;
reviewLegacyCodes(pipeAudit,pipeSnapshot,pipeActive,[]);
assert.equal(pipeAudit.independent,0);
delete pipeRow.transfer;
reviewLegacyCodes(pipeAudit,pipeSnapshot,pipeActive,[]);
assert.equal(pipeRow.successors,undefined);
assert.deepEqual(pendingCodes(pipeAudit),["7306305025"]);
console.log("AD/CVD historical routes verified",ad.routes,"all successors independently listed",ad.independent);
const archive = read("annex-ii-official").comparison;
assert.equal(checks.section122.comparison.length,archive.added.length+archive.removed.length);
for (const r of checks.section122.comparison) assert.ok(r.total>=r.matched && r.matched>=r.conditional);

for (const id of ["section232","fdaFlags"]) {
  const audit = checks[id];
  assert.equal(pendingCodes(audit).length+audit.independent,audit.unmatched.length);
  for (const row of audit.review) for (const s of row.successors || []) {
    const alerts = transferAlerts(s.code,[{id,audit}]);
    assert.equal(alerts.some(a=>a.previous===row.code),id==="section232" || !s.complete);
  }
}
// A recorded transfer alone cannot make a regulator flag apply or clear a warning.
const fake = read("fda-flags");
fake.codes["0811905200"] = [{flag:"FD4"}];
fake.codes["0811905210"] = [{flag:"FD4"}];
fake.codes["0811905290"] = [{flag:"FD1"}];
fake.codes["1901108500"] = [{flag:"FD4"}];
delete fake.codes["1901104400"];
const fda = inspectSources(manifest,Date.now(),n=>n==="fda-flags"?fake:read(n)).fdaFlags;
const sources = [{id:"fdaFlags", audit:fda}];
assert.ok(pendingCodes(fda).includes("0811905200"));
assert.equal(transferAlerts("1901104400",sources)[0].previous,"1901108500");
assert.deepEqual(transferAlerts("1901104400",sources)[0].missing,["FD4"]);
assert.deepEqual(transferAlerts("1901104900",sources),[]);
assert.equal(fake.codes["1901104400"],undefined);
assert.deepEqual(transferAlerts("0811905210",sources),[]);
assert.deepEqual(transferAlerts("0811905290",sources)[0].missing,["FD4"]);
assert.deepEqual(fake.codes["0811905290"],[{flag:"FD1"}]);

// Check distinct steel, aluminum and vehicle headings without inferring tax treatment.
const release = "2026HTSRev24";
const fixture = {release, url:chapter99Pdf, tables:{
  "16(c)(i)":[["7601",236]], "16(c)(ii)":[["7610.10.00",237]],
  "16(c)(iii)":[["7206",237]], "16(c)(iv)":[["7216.91.0010",237]], "16(c)(v)":[["7406.10.00",238]],
  "16(c)(vi)":[["8708.29.5160",238]], "16(c)(vii)":[["8413.91.9010",239]],
  "16(c)(viii)":[["8544.42.10",241]], "16(c)(ix)":[["8479.90.9596",241]], "16(c)(x)":[["8479.90.95",241]],
  "16(c)(xi)":[["8427.10.40",241]], "33(g)":[["8708.29",521]], "38(i)":[["8708.29.51",536]]
}};
assert.deepEqual(Object.keys(fixture.tables), Object.keys(noteLabels));
const now = Date.parse("2026-12-29T18:00:00Z");
const check = {...section232Review(fixture,release), checkedAt:new Date(now).toISOString()};
assert.equal(check.count,13);
const basic = "2027HTSBasic";
assert.match(notePdf(basic), /release=2027HTSBasic&/);
assert.equal(notePdf("2027HTSBasic&filename=x"),null);
const annual = {...section232Review({...fixture,release:basic,url:notePdf(basic)},basic),checkedAt:check.checkedAt};
assert.equal(transferEvidence(annual,basic,now).groups,13);
assert.equal(transferEvidence(annual,release,now),null);
assert.equal(transferEvidence({...annual,noteCounts:undefined},basic,now),null);
assert.equal(transferEvidence({...annual,count:12},basic,now),null);
assert.equal(transferEvidence({...check,noteCounts:undefined},release,now).groups,6);
assert.throws(()=>section232Review({...fixture,release:basic,url:notePdf(release)},basic));
for (const note of Object.keys(noteLabels)) {
  const bad = structuredClone(fixture);
  bad.tables[note].push(bad.tables[note][0]);
  assert.throws(()=>section232Review(bad,release));
  delete bad.tables[note];
  assert.throws(()=>section232Review(bad,release));
  const broken = structuredClone(annual);
  delete broken.noteCounts[note];
  assert.equal(transferEvidence(broken,basic,now),null);
}
const evidence = transferEvidence(check,release,now);
const compare = (old,next)=>compareNoteCoverage(evidence,old,next);
assert.deepEqual(compare("8479909596","8479909510").present.map(r=>r.note),["16(c)(x)"]);
assert.deepEqual(compare("8479909596","8479909591").missing.map(r=>r.note),["16(c)(ix)"]);
assert.deepEqual(compare("8708295160","8708295150").present.map(r=>r.note),["33(g)","38(i)"]);
assert.deepEqual(compare("8708295160","8708295190").missing.map(r=>r.note),["16(c)(vi)"]);
assert.deepEqual(compare("8413919010","8413919015").present,[]);
assert.equal(compare("8413919010","8413919011"),null);
assert.match(notePdf(release),/release=2026HTSRev24&/);
assert.equal(notePdf("bad&filename=a"),null);
const localComplete = {unmatched:["8479909596"],review:[{code:"8479909596",independent:true,
  successors:[{code:"8479909510",complete:true,missing:[],current:["9903.82.03"]}]}]};
const disagree = review232Transfers(localComplete,evidence);
assert.equal(disagree.independent,0,"Local overlap must not conceal a missing aluminum note");
assert.deepEqual(disagree.pending232[0].missing,["16(c)(ix)"]);
assert.deepEqual(disagree.pending232[0].present,["16(c)(x)"]);
assert.equal(transferAlerts("8479909510",[{id:"section232",audit:disagree}]).length,1);
assert.equal(localComplete.review[0].successors[0].complete,true);
const duplicate = review232Transfers({review:["8413919055","8413919060"].map(code=>({
  code,successors:[{code:"8413919044",complete:false}]}))},null);
assert.equal(duplicate.pending232.length,1);
assert.equal(duplicate.pending232[0].level,"unavailable");
assert.equal(compare("8413919010","8413919015").level,"unlisted");
assert.equal(disagree.pending232[0].level,"parent");
const confirmed=structuredClone(evidence);
confirmed.byCode["8479909510"].push({number:"8479.90.9510",note:"16(c)(ix)",page:241});
assert.equal(compareNoteCoverage(confirmed,"8479909596","8479909510").level,"exact");
const recovered=review232Transfers(disagree,confirmed);
assert.equal(recovered.independent,1);
const missingTable=review232Transfers(recovered,null);
assert.equal(missingTable.independent,0);
assert.equal(missingTable.pending232[0].level,"unavailable");
assert.equal(transferAlerts("8479909510",[{id:"section232",audit:missingTable}]).length,1);
assert.deepEqual(review232Transfers(missingTable,confirmed),recovered);
const pinned = {...section232Review({...fixture,url:notePdf(release)},release),checkedAt:check.checkedAt};
assert.equal(pinned.url,chapter99Pdf);
assert.equal(pinned.pdfUrl,notePdf(release));
assert.equal(transferEvidence(pinned,release,now).release,release);
assert.equal(transferEvidence({...check,pdfUrl:notePdf("2026HTSRev23")},release,now),null);
assert.equal(transferEvidence({...check,url:notePdf("2026HTSRev23")},release,now),null);
assert.throws(()=>section232Review({...fixture,url:notePdf("2026HTSRev23")},release));
assert.deepEqual(duplicate.pending232[0].previous,["8413919055","8413919060"]);
assert.deepEqual(duplicate.pending232[0].missing,[]);
assert.equal(transferEvidence(check,release,now+14*3600000),null);
const emptyOld = structuredClone(check);
emptyOld.byCode["8479909596"]=[];
assert.equal(transferEvidence(emptyOld,release,now,localComplete),null);
assert.equal(transferEvidence(check,release,now-61000),null);
for (const patch of [{release:"2026HTSRev25"},{url:"invalid"},{checkedAt:"bad"},{failedAt:check.checkedAt},{byCode:{}}])
  assert.equal(transferEvidence({...check,...patch},release,now),null);
for (const patch of [{note:"other"},{page:-1},{number:"8708.29"},{number:8479}]) {
  const broken = structuredClone(check);
  Object.assign(broken.byCode["8479909510"][0], patch);
  assert.equal(transferEvidence(broken,release,now),null);
}
assert.throws(()=>section232Review(fixture,"2026HTSRev25"));
for (const values of [undefined,[],[["not-code",100]],[["8479.90.95",0]]])
  assert.throws(()=>section232Review({...fixture,tables:{...fixture.tables,"16(c)(x)":values}},release));

const base = {document_number:"2026-22925",title:"China exclusion extension",
  html_url:"https://www.federalregister.gov/documents/2026/11/10/2026-22925/example",publication_date:"2026-11-10"};
const candidate = {...base,document_number:"test",title:"China Section 301 exclusions"};
const mexico = {...base,document_number:"other",title:"Section 301 investigation of Mexico"};
assert.equal(exclusionBulletins({count:3,results:[base,candidate,mexico]}).length,1);
for (const title of ["Notice of Product Exclusion Extensions","Extension of Exclusions for Technology Transfer, Intellectual Property, and Innovation"])
  assert.equal(exclusionBulletins({count:2,results:[base,{...candidate,title}]}).length,1);
for (const data of [{count:1,results:[candidate]},{count:2,results:[base]},{count:2,results:[base,base]},{}])
  assert.throws(()=>exclusionBulletins(data));
console.log("Passed review checks for notice scope, duplicate cases, transfers, historical prefixes and USTR bulletin completeness.");

assert.equal(transferEvidence(check,release,now,{unmatched:["8413919055"]}),null);
assert.equal(compare("8413919010","8708295150"),null);
assert.equal(exclusionBulletins({count:2,results:[base,{...candidate,title:"9903.88.70 update"}]}).length,1);
assert.throws(()=>exclusionBulletins({count:2,results:[base,candidate,candidate]}));

import { buildCaseIndex, filterCaseIndex, latestReference, reviewedTruckCover } from "../public/case-review.js";
const truckAd={...docket,case:"A-570-223",product:"Truck Bed Covers",
  notice:"https://www.federalregister.gov/documents/2026/11/02/2026-22353/example"};
const truckCvd={case:"C-570-224",product:"Truck Bed Covers",codes:["8708295160"],prefixes:[],
  notice:"https://www.federalregister.gov/documents/2026/12/14/2026-25276/example",
  scope:{digest:"ba35a54b2c6e0374096f933c7a781c8b845147ebadc2ee9dd6c5ff6a1cf2b96f"}};
const pair={cases:[truckCvd],withoutHts:[truckAd]};
const covers=addItaCases("8708295150",[],pair);
assert.deepEqual(covers.map(r=>r.caseNumbers[0]).sort(),["A-570-223","C-570-224"]);
assert.ok(covers.every(r=>r.matchType==="scope-transfer" && r.rate===undefined && !r.autoApply));
for (const n of ["8708295190","87082951","87082951500"]) assert.deepEqual(addItaCases(n,[],pair),[]);
assert.deepEqual(addItaCases("8708295150",[],{...pair,discoveryError:true}),[]);
for (const record of [truckAd,truckCvd]) {
  for (const patch of [{retained:true},{product:"Car"},{notice:record.notice.replace("2026-2","2026-8")},
    {notice:record.notice.replace(".gov/",".gov.example/")},{notice:record.notice.replace("2026/","2028/")}])
    assert.equal(reviewedTruckCover({...record,...patch}),null);
}
assert.equal(reviewedTruckCover({...truckCvd,scope:{digest:"new"}}),null);
assert.equal(latestReference({...truckAd,notice:42}),null);
const index=buildCaseIndex(read("adcvd"),ita,read("hts-search-index").value);
assert.ok(index.length>=ita.cases.length+ita.withoutHts.length);
assert.deepEqual([...new Set(index.flatMap(row=>row.retiredLocal))].sort(),[...checks.adcvdLocal.unmatched].sort());
assert.ok(filterCaseIndex(index,"3921.19.0090").some(r=>r.id==="A-570-899"));
assert.equal(filterCaseIndex(index,"a-570-899").length,1);
assert.equal(filterCaseIndex(index,"不存在该案件").length,0);
assert.throws(()=>buildCaseIndex({entries:[]},{cases:[truckAd],withoutHts:[truckAd]},[]));
console.log("AD/CVD searchable case index, primary notice validation and historical scope split passed.");

import { depositTables } from "../public/deposit-tables.js";
import { instructions, instructionTables } from "../public/cbp-instructions.js";
import { cbpSummary, checkInstruction } from "../public/cbp-watch.js";
import { caseAlert, depositReview, instructionFor, companyRows, tableFor, depositAudit, latestDepositSource } from "../public/deposit-review.js";
const verifiedAt=new Date().toISOString().replace(/\.\d{3}Z$/,"Z");
const cbpStatus={attemptedAt:verifiedAt,cases:Object.fromEntries(Object.entries(instructions).map(
  ([id,v])=>[id,{message:v.number,revision:v.revision,verifiedAt,status:"ok"}]))};
const sourceSnapshot = {discoveryError:false, discovery:{through:"2026-12-30"},cbpStatus};
const reviewed = (record,snapshot=sourceSnapshot)=>depositReview(record,snapshot,latestReference(record));
let namedRows=0, groupRows=0, verifiedRows=0;
const fixtures = [];
const pins=JSON.parse(readFileSync(new URL("./cbp-pins.json",import.meta.url),"utf8"));
assert.deepEqual(Object.keys(instructions).sort(),Object.keys(pins).sort());
for (const [id,table] of Object.entries({...depositTables,...instructionTables})) {
  const latest=latestDepositSource(table);
  const record={case:id,product:table.product,scope:{digest:table.scope},noHts:!table.scope,
    checkedAt:"2026-12-30T00:00:00Z",
    notice:"https://www.federalregister.gov/documents/"+latest.date.replaceAll("-","/")+"/"+latest.number+"/sample"};
  const review=reviewed(record);
  fixtures.push(record);
  const cbp=instructionFor(review);
  assert.deepEqual([cbp.number,cbp.imn,cbp.notice,cbp.effective,cbp.sent],
    [pins[id].message,pins[id].imn,latest.number,pins[id].effective,pins[id].sent]);
  if (id==="C-570-221") {
    assert.equal(cbp.stopped,true);
    assert.equal(tableFor(review),null);
    assert.equal(tableFor({...review,stopped:false}),null);
    assert.equal(cbp.number,"6331401");
  } else {
    assert.ok(tableFor(review),id);
    for (const row of tableFor(review).rows) {
      if (row.caseId) {
        assert.ok(row.caseId.startsWith(id+"-") && /^[AC]-570-\d{3}-\d{3}$/.test(row.caseId));
        verifiedRows++;
      }
    }
  }
  const named=companyRows(review);
  namedRows+=named.length;
  const groups=table.rows.filter(r=>r.group);
  if (!review.stopped) groupRows+=groups.length;
  assert.equal(groups.length,depositTables[id] || ["A-570-992","C-570-107","C-570-229"].includes(id) ? 1 : 0);
  if (groups.length) assert.equal(groups[0].group,id.startsWith("A")?"China-wide Entity":"All Others");
  assert.equal(companyRows(review,"No Such Manufacturer").length,0);
  assert.equal(companyRows(review,"All Others").length,0);
  assert.equal(companyRows(review,"...").length,0);
  if (id==="A-570-904") {
    assert.ok(table.rows.every(row=>/^\d+\.\d{2}$/.test(row.usdPerKg) && row.percent===undefined && !row.margin));
    assert.equal(named.filter(r=>r.appendix==="II" && r.usdPerKg==="0.95").length,13);
    assert.equal(named.filter(r=>r.appendix==="III" && r.usdPerKg==="2.42").length,5);
    assert.equal(companyRows(review,"Ningxia Huahui")[0].usdPerKg,"0.96");
  } else {
    if (instructionTables[id]) assert.ok(named.every(row=>row.caseId && (row.company || row.exporter)));
    else assert.ok(named.every(row=>id.startsWith("A") ? row.producer && row.exporter && row.margin : row.company && !row.margin));
    assert.ok(table.rows.every(row=>/^\d+\.\d{2}$/.test(row.percent)));
  }
  if (table.followUp) {
    const original=record.notice.replace(latest.number,table.source.number)
      .replace(latest.date.replaceAll("-","/"),table.source.date.replaceAll("-","/"));
    assert.equal(tableFor(reviewed({...record,notice:original})),null);
  }
  for (const patch of [{retained:true},{scope:{digest:"revised"}},{product:"Different product"},
      {checkedAt:null},{notice:""},{notice:record.notice.replace(latest.number,"2026-99999")}]) {
    assert.equal(tableFor(reviewed({...record,...patch})),null,id);
    assert.equal(instructionFor(reviewed({...record,...patch})),null,id);
  }
  for (const patch of [{discoveryError:true},{failed:{[id]:"error"}},{discovery:{through:"2025-12-31"}},
      {discovery:{through:"2026-12-30",multipleLatest:[id]}}]) {
    assert.equal(tableFor(reviewed(record,{...sourceSnapshot,...patch})),null,id);
  }
}
assert.deepEqual([fixtures.length,namedRows,groupRows,verifiedRows],[56,412,39,410]);
const fixtureSnapshot={...sourceSnapshot,cases:fixtures,withoutHts:[]};
const cbpIndex=buildCaseIndex({entries:[]},fixtureSnapshot,[]);
const reviewOf=id=>cbpIndex.find(r=>r.id===id).deposit;
const audit=depositAudit(fixtureSnapshot,latestReference);
assert.deepEqual([audit.available,audit.named,audit.paused,audit.stopped.map(r=>r.id)],[55,412,[],["C-570-221"]]);
assert.equal(filterCaseIndex(cbpIndex,"6331401")[0].id,"C-570-221");
assert.equal(filterCaseIndex(cbpIndex,"6335406","Hangzhou Ailong")[0].id,"C-570-915");
assert.equal(filterCaseIndex(cbpIndex,"C570915004")[0].id,"C-570-915");
assert.equal(filterCaseIndex(cbpIndex,"C-570-229-002","Shougang Holding").length,0);
assert.equal(filterCaseIndex(cbpIndex,"A-570-886-027").length,1);
assert.match(caseAlert(reviewOf("A-570-886"),"A-570-886-027"),/已停用/);
const tyre=companyRows(reviewOf("A-570-016"),"Triangle Tyre")[0];
assert.deepEqual([tyre.retired,tyre.caseId,tyre.percent],["A-570-016-183","A-570-016-000","76.46"]);
assert.equal(companyRows(reviewOf("A-570-890")).length,11);
assert.equal(companyRows(reviewOf("A-570-890"),"Fine Furniture")[0].retired,undefined);
assert.equal(companyRows(reviewOf("A-570-890"),"Nathan Rattan")[0].retired,"A-570-890-043");
assert.equal(companyRows(reviewOf("A-570-044"),"Sanmei")[0].retired,"A-570-044-014");
assert.equal(companyRows(reviewOf("A-570-601"),"Shanghai Tainai")[0].retired,"A-570-601-036");
assert.equal(companyRows(reviewOf("A-570-992")).length,0);
assert.equal(filterCaseIndex(cbpIndex,"A-557-992-000").length,0);
const extrusionAd=reviewOf("A-570-967"),extrusionCvd=reviewOf("C-570-968");
assert.deepEqual(filterCaseIndex(cbpIndex,"6296403").map(r=>r.id),["A-570-967","C-570-968"]);
assert.deepEqual(filterCaseIndex(cbpIndex,"6296403","Ningbo Lianda Winch").map(r=>r.id),["C-570-968"]);
assert.equal(filterCaseIndex(cbpIndex,"A-201-994-000").length,0);
assert.equal(filterCaseIndex(cbpIndex,"C-201-995-000").length,0);
assert.equal(companyRows(extrusionAd).length,18);
assert.equal(companyRows(extrusionCvd).length,6);
assert.ok(companyRows(extrusionAd).every(r=>r.exporter && r.percent==="86.01" && r.caseId==="A-570-967-000" && !r.retired));
assert.ok(companyRows(extrusionCvd).every(r=>r.company && r.percent==="164.29" && r.producerOrExporter && r.adverse));
assert.equal(companyRows(extrusionAd,"A-570-967-000","Not listed here").length,0);
assert.equal(companyRows(extrusionAd,"Ningbo Lianda Winch").length,0);
assert.equal(companyRows(extrusionCvd,"C-570-968-163","Ningbo Lianda Winch").length,1);
assert.equal(companyRows(extrusionCvd,"C-570-968-162","Ningbo Lianda Winch").length,0);
for (const id of ["A-570-967","C-570-968"]) {
  const copy=structuredClone(fixtureSnapshot);
  Object.assign(copy.cbpStatus.cases[id],{status:"changed",related:"6296403"});
  const row=reviewed(fixtures.find(r=>r.case===id),copy);
  assert.equal(tableFor(row),null);
  assert.match(row.paused,/范围裁定.*6296403/);
  assert.deepEqual(companyRows(row),[]);
}
const target=fixtures.find(r=>r.case==="C-570-915");
const stamp=Date.parse(verifiedAt);
for (const [delay,status,blocked] of [[0,"ok",false],[18,"due",false],[36,"stale",true]]) {
  const at=stamp+delay*3600000;
  const result=checkInstruction(target.case,cbpStatus,at);
  assert.deepEqual([result.status,result.blocked],[status,blocked]);
  assert.equal(!!tableFor(depositReview(target,fixtureSnapshot,latestReference(target),at)),!blocked);
}
for (const patch of [{status:"inactive"},{status:"newer",related:"1234567"},{status:"unavailable"},
    {status:"changed"},{status:"missing"},{verifiedAt:null},{revision:"different"},{message:"0000000"}]) {
  const copy=structuredClone(fixtureSnapshot);
  Object.assign(copy.cbpStatus.cases[target.case],patch);
  const summary=cbpSummary(copy.cbpStatus);
  assert.equal(summary.blocked,1);
  assert.equal(depositAudit(copy,latestReference).available,54);
  const row=reviewed(target,copy);
  assert.equal(tableFor(row),null);
  assert.deepEqual(companyRows(row),[]);
  const warningIndex=buildCaseIndex({entries:[]},copy,[]);
  assert.equal(filterCaseIndex(warningIndex,"C-570-915-004")[0].id,target.case);
  assert.equal(filterCaseIndex(warningIndex,"6335406")[0].deposit.paused,row.paused);
  if (patch.related) assert.match(filterCaseIndex(warningIndex,patch.related)[0].deposit.paused,/1234567/);
}
assert.equal(tableFor(reviewed(target,{...fixtureSnapshot,cbpStatus:null})),null);
assert.equal(filterCaseIndex(cbpIndex,"A-570-106-000","Oppein").length,1);
assert.equal(filterCaseIndex(cbpIndex,"C-570-229-000","Unknown").length,0);
assert.equal(companyRows(reviewOf("C-570-915"),"C-570-915-004")[0].percent,"76.07");
assert.equal(companyRows(reviewOf("C-570-229"),"Shougang Jingtang")[0].percent,"199.11");
assert.equal(companyRows(reviewOf("A-570-904"),"A-570-904-094")[0].usdPerKg,"0.96");
assert.equal(companyRows(reviewOf("C-570-107"),"Jiangsu Xiangsheng").length,0);
assert.equal(companyRows(reviewOf("C-570-107"),"KM Cabinetry","Zhongshan")[0].caseId,"C-570-107-028");
assert.equal(companyRows(reviewOf("A-570-886"),"Crown")[0].caseId,"A-570-886-000");
assert.equal(companyRows(reviewOf("A-570-122"),"Nantong Botao")[0].retired,"A-570-122-013");
assert.equal(companyRows(reviewOf("A-570-223")).some(row=>row.caseId),false);
assert.equal(depositTables["A-570-220"].rows[0].percent,"95.61");
assert.equal(tableFor(reviewOf("A-570-220")).rows[0].percent,"98.79");
assert.equal(tableFor(reviewOf("A-570-220")).cbp.effective,"2026-11-27");
assert.equal(tableFor(reviewOf("A-570-220")).cbp.number,"6331403");
assert.equal(depositTables["C-570-185"].rows.length,3);
assert.equal(depositTables["C-570-185"].rows[0].percent,"3.14");
assert.equal(depositTables["C-570-189"].rows.length,5);
assert.equal(depositTables["A-570-182"].rows[0].percent,"49.01");
assert.equal(depositTables["A-570-182"].rows[0].margin,"49.08");
assert.equal(depositTables["A-570-200"].rows[0].percent,"87.25");
const validatedTruck={...truckAd,checkedAt:"2026-12-29T10:00:00Z",noHts:true,codes:[],prefixes:[]};
const proof=reviewed(validatedTruck);
assert.equal(companyRows(proof,"ningbo scarman").length,2);
const corrected=companyRows(proof,"Ningbo Scarman Auto Parts Co Ltd","Ningbo Scarman International Trading");
assert.equal(corrected.length,1);
assert.deepEqual([corrected[0].percent,corrected[0].margin,corrected[0].corrected],["49.38","49.56",true]);
assert.ok(!companyRows(proof,"Ningbo Scarman").some(row=>row.producer===row.exporter));
assert.equal(companyRows(proof,"Scarman","Golden Sun").length,0);
assert.equal(depositTables["C-570-224"].rows.find(r=>r.company?.includes("Golden Sun")).percent,"11.60");
assert.match(depositTables["A-570-198"].rows[0].producer,/^Huanghua/);
assert.match(depositTables["A-570-198"].rows[0].exporter,/^Hebei/);
assert.equal(depositTables["A-570-211"].rows.length,17);
assert.equal(depositTables["C-570-212"].rows.length,12);
assert.equal(depositTables["C-570-210"].rows[0].footnote,"10");
const sample={...sourceSnapshot,cases:[],withoutHts:[validatedTruck]};
const account = depositAudit(sample,latestReference);
assert.deepEqual([account.available,account.named,account.paused.length],[1,17,55]);
assert.equal(depositAudit({...sample,discoveryError:true},latestReference).available,0);
assert.equal(checks.adcvdOfficial.deposits.available+checks.adcvdOfficial.deposits.paused.length+checks.adcvdOfficial.deposits.stopped.length,56);
assert.equal(checks.adcvdOfficial.deposits.available,index.filter(r=>tableFor(r.deposit)).length);
assert.equal(tableFor(reviewed(validatedTruck,{...sourceSnapshot,discovery:{through:"2027-02-30"}})),null);
const productProof=addItaCases("8708295150",[],sample)[0];
assert.deepEqual(productProof.deposit,proof);
assert.equal(productProof.rate,undefined);
assert.ok(!JSON.stringify(productProof).includes("49.38"));
const searchable=buildCaseIndex({entries:[]},sample,[{htsno:"8708.29.5150"}]);
assert.equal(filterCaseIndex(searchable,"8708295150","Ningbo Scarman").length,1);
assert.equal(filterCaseIndex(searchable,"C-570-224","Ningbo Scarman").length,0);
assert.equal(filterCaseIndex(searchable,"","Unknown company").length,0);
console.log("Reviewed deposit evidence: 56 primary CBP messages plus 1 joint ruling, 55 tables, 412 named records, 39 groups, corrected roles and invalidation passed.");
