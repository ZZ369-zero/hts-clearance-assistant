import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flagNotices, noticesFor, flagReviewIssue, validateFlagRefresh, checkedFlagNotice } from "../public/flag-evidence.js";
import { checkBulletin, compareBulletins } from "./flag-review.js";
import { matchCertificationRules } from "../public/certification-rule-engine.js";

const read = n=>JSON.parse(readFileSync(new URL("../public/data/"+n+".json",import.meta.url),"utf8"));
const epaFlags = read("epa-flags"), fdaFlags = read("fda-flags");
const fda = (htsno,source=fdaFlags)=>matchCertificationRules({htsno},{fdaFlags:source}).filter(m=>m.flagSource);
const epa = htsno=>matchCertificationRules({htsno},{epaFlags}).filter(m=>m.flagSource);
for (const [id,data] of [["epaFlags",epaFlags],["fdaFlags",fdaFlags]]) {
  validateFlagRefresh(id,data,data);
  const flag = Object.keys(data.flags)[0];
  const rewind = {...data,flags:{...data.flags,[flag]:{...data.flags[flag],datasetDate:"2000-01-01"}}};
  assert.throws(()=>validateFlagRefresh(id,rewind,data));
  assert.throws(()=>validateFlagRefresh(id,{...data,count:data.count-1},data));
  const bigger = {...data,flags:{...data.flags,[flag]:{...data.flags[flag],count:2*data.flags[flag].count}}};
  assert.throws(()=>validateFlagRefresh(id,data,bigger));
}
assert.equal(epa("8428330000")[0].id,"epa-flag-ep3");
assert.equal(epa("84283300").length,0);
assert.equal(epa("8509805095")[0].id,"epa-flag-ep5");
for (const h of ["98010011","9801001100"]) {
  assert.deepEqual(fda(h)[0].matchedExactCodes,[]);
  assert.deepEqual(fda(h)[0].matchedPrefixes,["98010011"]);
}
const fixture = {codes:{"98010011":[{flag:"FD3"}],"9801001100":[{flag:"FD2"}]}};
assert.equal(fda("9801001100",fixture)[0].id,"fda-flag-fd2");
fixture.codes["9801001100"].push({flag:"FD4"});
assert.equal(fda("9801001100",fixture).length,0);
const cbp = flagNotices.find(n=>n.id==="68290408");
const sample = "CSMS # 68290408 FD3 was also changed to FD2 for HTS 3001.90.0150";
assert.equal(checkBulletin(cbp,sample)[0].code,"3001900150");
for(const bad of ["FD3","3001.90.0150","FD2","68290408"])
  assert.throws(()=>checkBulletin(cbp,sample.replace(bad,"other")));
const epaBulletin = noticesFor("epaFlags").find(n=>n.id===cbp.id);
const epaText = "CSMS # 68290408 EPA removed 8 EP5 and EP7 flags, added 19 EP5 and EP7 flags, and added 1 EP6 tariff flag.";
assert.deepEqual(checkBulletin(epaBulletin,epaText),[]);
assert.throws(()=>checkBulletin(epaBulletin,epaText.replace("19","18")));
assert.throws(()=>checkBulletin(epaBulletin,sample));
assert.throws(()=>checkBulletin(cbp,epaText));
const now = Date.now();
const html = n=>n.id==="65047297" ?
  "CSMS # 65047297 FDA tariff flag was updated from FD3 to FD1 for HTS 0301.11.0090 and for HTS 0511.91.0010" :
  "CSMS # "+n.id+" "+n.groups.map(([from,flag,keys])=>
  "The FDA tariff flag "+(from ? from+" was "+(n.id==="68290408"?"also ":"")+"changed to "+flag+" for " :
  "("+flag+") was added to ")+keys.split(" ").map(k=>"HTS "+k.slice(0,4)+"."+k.slice(4,6)+"."+k.slice(6)).join(" and ")).join(" ");
const newNotice = flagNotices.find(n=>n.id==="65047297");
for (const bad of ["FD1","FD3","0301.11.0090","0511.91.0010"])
  assert.throws(()=>checkBulletin(newNotice,html(newNotice).replace(bad,"other")));
const data = {generatedAt:new Date(now).toISOString(),codes:{},flags:fdaFlags.flags};
for (const n of flagNotices) for (const [,flag,keys] of n.groups)
  for (const code of keys.split(" ")) data.codes[code]=[{flag}];
const active = new Set(Object.keys(data.codes));
const result = {...await compareBulletins("fdaFlags",data,active,html), checkedAt:data.generatedAt};
assert.equal(result.samples.length,11);
assert.equal(flagReviewIssue("fdaFlags",result,data,now),"");
const evidence = (r,t=now)=>checkedFlagNotice(data,"3001900150","FD2",r,t);
assert.equal(evidence(result)?.id,cbp.id);
assert.equal(evidence(result,now+14*3600000),null);
assert.equal(evidence(result,now-61000),null);
assert.equal(evidence({...result,checkedAt:new Date(now+12*3600000).toISOString()},now+14*3600000),null);
for (const code of ["0301110090","0511910010"])
  assert.equal(checkedFlagNotice(data,code,"FD1",result,now)?.id,"65047297");
for (const patch of [{sourceHashes:{}},{samples:[...result.samples,result.samples[0]]},
    {samples:result.samples.map(s=>s.code==="3001900150"?{...s,listed:["FD3"]}:s)},
    {bulletinIds:result.bulletinIds.filter(id=>id!==newNotice.id)}])
  assert.equal(evidence({...result,...patch}),null);
for (const patch of [{generatedAt:undefined},{retainedPreviousRows:true},{flags:{}},{codes:{}}])
  assert.equal(checkedFlagNotice({...data,...patch},"3001900150","FD2",
    {...result,sourceGeneratedAt:({...data,...patch}).generatedAt},now),null);
data.codes["3001900150"].push({flag:"FD3"});
assert.equal(evidence(result),null);
assert.equal((await compareBulletins("fdaFlags",data,active,html)).samples.find(s=>s.id===cbp.id).status,"different");
for (const patch of [{failedAt:data.generatedAt},{sourceGeneratedAt:"old"},{failedBulletins:[cbp.id]},{samples:[]}]) {
  const invalid = {...result,...patch};
  assert.equal(evidence(invalid),null);
  assert.ok(flagReviewIssue("fdaFlags",invalid,data,now));
}
data.codes["3001900150"]=[{flag:"FD3"}];
assert.equal(evidence(result),null);
assert.match(flagReviewIssue("fdaFlags",result,data,now),/3001900150 \/ FD2/);
const diff = await compareBulletins("fdaFlags",data,active,html);
assert.equal(diff.samples.filter(s=>s.status==="different").length,1);
assert.equal(evidence({...result,...diff}),null);
console.log("EPA/FDA source identity, flag counts, prefix handling and CBP sample checks passed.");
