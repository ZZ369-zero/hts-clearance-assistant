import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assessOrigin, originScenario, reviewedOriginEdition } from "../public/origin-estimate.js";

const read = name => JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url),"utf8"));
const manifest = read("manifest");
const index = read("hts-search-index");
const chapter = read("chapter99");
const policy = read("policy-rules");
const exemptions = read("forced-labor-exemptions");
const item = code => index.value.find(r=>r.htsno===code);
const baseRow = item("3923.21.00.95");
const check = (origin="VN", row=baseRow, overrides={})=>assessOrigin({
  origin,row,manifest,index,chapter,policy,exemptions,now:Date.parse(manifest.generatedAt),...overrides
});
const altered = (snapshot, mutate)=>{
  const copy = structuredClone(snapshot);
  mutate(copy);
  return copy;
};
const blocked = async overrides=>{
  const report = await check("CA",baseRow,overrides);
  assert.ok(report.issue,"invalid evidence must not produce an estimate");
  assert.equal(originScenario(report,"charge","100","1"),null);
};
await blocked({manifest:{...manifest,release:{name:"unverified"}}});
assert.equal(reviewedOriginEdition("2027HTSBasic"),true);
assert.equal(reviewedOriginEdition("2026HTSRev24"),true);
await blocked({manifest:{...manifest,release:{name:"2027HTSRev1"}}});
if (!reviewedOriginEdition(manifest.release.name)) {
  console.warn("Unreviewed HTS release. Four-origin scenarios correctly disabled pending Chapter 99 review.");
} else {
  for (const origin of ["VN","IN","CA","MX"]) {
    const report = await check(origin);
    assert.equal(report.issue,undefined);
    assert.equal(report.release,manifest.release.name);
    const pending = originScenario(report,"pending","10000","");
    assert.equal(pending.total,null);
    assert.equal(pending.baseAmount,300);
    assert.equal(pending.extraAmount,origin==="VN" ? 1250 : 1000);
    assert.equal(originScenario(report,"charge","10000","").total,origin==="VN" ? 1550 : 1300);
    const free = originScenario(report,"usmca","10000","");
    assert.equal(free.total,report.agreement ? 0 : null);
    assert.equal(free.exclusion,report.agreement || "");
    const laptop = await check(origin,item("8471.30.01.00"));
    assert.equal(laptop.excluded,true);
    for (const mode of ["pending","charge","usmca"]) {
      const quote = originScenario(laptop,mode,"800","");
      assert.equal(quote.exclusion,"9903.05.86");
      assert.equal(quote.extraAmount,0);
    }
  }

  const ordinaryFree = await check("MX",item("8421.39.01.15"));
  assert.equal(ordinaryFree.base,0);
  assert.equal(originScenario(ordinaryFree,"pending","500","").total,null);
  assert.equal(originScenario(ordinaryFree,"charge","500","").total,50);
  assert.equal(originScenario(ordinaryFree,"usmca","500","").exclusion,"9903.05.94");

  const piece = await check("CA",item("8201.60.00.00"));
  assert.equal(originScenario(piece,"charge","10000","200").total,1282);
  assert.equal(originScenario(piece,"usmca","10000","").total,0);
  for (const n of ["","-1","0","1.1","1e2","001","NaN","Infinity"])
    assert.ok(originScenario(piece,"charge","1",n).issue);
  for (const n of ["","-1","0","1.111","1e2","NaN","Infinity","1234567890123"])
    assert.ok(originScenario(piece,"charge",n,"1").issue);

  for (const special of ["Free (A,SG)","Free (S+)","See note 11 (S)","Free (S) 5% (A)",""]) {
    const row = {...baseRow,special};
    const updated = {...index,value:index.value.map(r=>r===baseRow ? row : r)};
    const report = await check("MX",row,{index:updated});
    assert.equal(report.allowAgreement,false);
    assert.equal(originScenario(report,"usmca","2500","").total,null);
  }
  const compound = {...baseRow,general:"2.3¢/kg + 7%"};
  const changed = {...index,value:index.value.map(r=>r===baseRow ? compound : r)};
  assert.equal(originScenario(await check("CA",compound,{index:changed}),"charge","100",""),null);
  for (const htsno of ["3923.21.00","3923.21.00.9x","9802.00.80.00","9903.05.84.00","0000.00.00.00"])
    await blocked({row:{...baseRow,htsno}});
  await blocked({origin:"CN"});
  await blocked({origin:"US"});
  await blocked({now:Date.parse("2026-07-24T04:00:59Z")});
  await blocked({row:{...baseRow,general:"Free"}});
  await blocked({index:{...index,generatedAt:"2025-01-01"}});
  await blocked({manifest:{...manifest,failedSources:["policyRules"]}});
  await blocked({manifest:altered(manifest,m=>m.sources.find(s=>s.id==="policyRules").state.detail.retainedPreviousRules=true)});
  await blocked({manifest:altered(manifest,m=>m.sources.find(s=>s.id==="chapter99").state.status="error")});
  await blocked({manifest:altered(manifest,m=>m.integrity.htsStatus.invalid=1)});
  await blocked({exemptions:altered(exemptions,e=>e.rules["9903.05.86"].codes[0]="3923.21.00")});
  await blocked({exemptions:altered(exemptions,e=>e.rules["9903.05.86"].effectiveTo="2026-11-09")});
  await blocked({exemptions:altered(exemptions,e=>delete e.rules["9903.05.90"])});
  const canada = p=>p.rules.find(r=>r.country==="Canada");
  await blocked({policy:altered(policy,p=>canada(p).rate=12.5)});
  await blocked({policy:altered(policy,p=>canada(p).exemptionsText="9903.05.85-9903.05.92")});
  await blocked({policy:altered(policy,p=>canada(p).effectiveFrom="2027-07-24T04:01:00.000Z")});
  await blocked({policy:altered(policy,p=>p.rules.push(canada(p)))});
  const without = code=>({...chapter,value:chapter.value.filter(r=>r.htsno!==code)});
  for (const code of ["9903.05.29","9903.05.86","9903.05.90"]) await blocked({chapter:without(code)});
  const noCanadianProof = await check("CA",baseRow,{chapter:without("9903.05.93")});
  assert.equal(noCanadianProof.allowAgreement,false);
  assert.equal(originScenario(noCanadianProof,"usmca","2500","").total,null);
  console.log("VN, IN, CA and MX conditional scenarios, USMCA, note 52(b), units and invalid evidence verified.");
}
