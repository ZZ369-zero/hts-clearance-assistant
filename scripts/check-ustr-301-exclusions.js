import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { applyChapter99ExclusionRules, normalizeUstrEntryDate, ustrPeriods, chapter99Period, listedExclusionHeading, conditionalExclusionFor } from "../public/ustr-301-exclusion-engine.js";

const chapter99 = JSON.parse(await readFile(new URL("../public/data/chapter99.json", import.meta.url), "utf8"));
const rowsByCode = new Map(chapter99.value.filter((row) => ["9903.88.01", "9903.88.03", "9903.88.69"].includes(row.htsno)).map((row) => [row.htsno, row]));
assert.equal(rowsByCode.size, 3, "Deployed data must contain both base headings and the exclusion heading");
const subject = Object.freeze({ htsno: "3923.21.00.95", general: "3%" });
const sprayerPart = Object.freeze({ htsno: "8424.90.90.80", general: "Free" });
const rules = [
  { code: "9903.88.03", group: "301", autoApply: true, rate: 25, note: "基础 301 加征" },
  { code: "9903.88.69", group: "301", autoApply: false, rate: null },
  { code: "other-test-duty", group: "OTHER", autoApply: true, rate: 12.5 }
];
const originalRules = structuredClone(rules);
const originalRows = structuredClone([...rowsByCode]);
rules.forEach(Object.freeze);
Object.freeze(rules);
const sprayerRules = Object.freeze([
  rules[0],
  rules[1],
  Object.freeze({ code: "9903.82.09", group: "232", autoApply: true, rate: 25, note: "232 铝制衍生品" })
]);
const originalSprayerRules = structuredClone(sprayerRules);
const context = { originCountry: "China", entryDate: "2026-09-26" };
const apply = (overrides = {}, row = subject, data = rowsByCode, inputRules = rules) => applyChapter99ExclusionRules(inputRules, data, row, { ...context, ...overrides });
const applySprayer = (overrides = {}, row = sprayerPart, data = rowsByCode, inputRules = sprayerRules) => applyChapter99ExclusionRules(inputRules, data, row, { ...context, ...overrides });
const baseRule = (result) => result.find((rule) => rule.code === "9903.88.03");
const total = (result) => result.filter((rule) => rule.autoApply && !rule.exempt && !rule.exclusionApplies).reduce((sum, rule) => sum + (rule.rate || 0), 0);
const assertExcluded = (result, label) => {
  const base = baseRule(result);
  assert.equal(base.exclusionApplies, true, label);
  assert.equal(base.autoApply, false, label);
  assert.equal(base.exemptionStatus, "已排除", label);
  assert.equal(base.rate, 25, "The original 25% remains visible for audit");
  assert.equal(total(result), 12.5, "Only the 301 contribution changes from 25 to zero; other duties remain");
};
const assertNotExcluded = (result, label) => {
  assert.notEqual(baseRule(result).exclusionApplies, true, label);
  assert.equal(baseRule(result).autoApply, true, label);
  assert.equal(total(result), 37.5, label);
};
const assertSprayerExcluded = (result, label) => {
  const base = baseRule(result);
  const aluminum232 = result.find((rule) => rule.code === "9903.82.09");
  assert.equal(base.exclusionApplies, true, label);
  assert.equal(base.autoApply, false, label);
  assert.equal(base.exemptionStatus, "已排除", label);
  assert.equal(base.rate, 25, "The excluded 301 rate remains visible for audit");
  assert.equal(base.exemptionMatchedHts, sprayerPart.htsno, label);
  assert.match(base.summaryZh, /20\(vvv\)\(iii\)\(12\)/, label);
  assert.equal(base.possibleExemptions.length, 0, "The exact listed exclusion is not left as a possible exemption");
  assert.equal(aluminum232.autoApply, true, "The independent aluminum Section 232 duty stays applied");
  assert.notEqual(aluminum232.exclusionApplies, true, "The USTR 301 exclusion must not spill into Section 232");
  assert.equal(aluminum232.rate, 25, "9903.82.09 remains 25%");
  assert.equal(total(result), 25, "Only the aluminum Section 232 duty remains in the additional-duty total");
};
const assertSprayerNotExcluded = (result, label) => {
  assert.notEqual(baseRule(result).exclusionApplies, true, label);
  assert.equal(baseRule(result).autoApply, true, label);
  assert.equal(total(result), 50, label);
};

const heading = rowsByCode.get("9903.88.69");
const periods = ustrPeriods(chapter99.value);
assert.equal(periods["9903.88.70"].from,"2024-01-01");
assert.equal(ustrPeriods([...chapter99.value,heading])[heading.htsno],null);
assertExcluded(apply({periods:{...periods,"9903.88.70":null}}),"Independent .70 conflict");
for (const bad of [null,{}, {...periods[heading.htsno],through:"2027-02-01"}, {...periods[heading.htsno],from:"2024-01-01"}]) {
  const conflict={periods:{...periods,[heading.htsno]:bad}};
  assertNotExcluded(apply(conflict),"Conflicting .69 evidence");
  assertSprayerNotExcluded(applySprayer(conflict),"Conflicting .69 evidence");
  assert.equal(baseRule(apply(conflict)).exemptionStatus,"期限待核");
}
assert.deepEqual(chapter99Period(heading), {from:"2024-06-15",through:"2027-01-09",agrees:true});
assert.equal(chapter99Period({...heading,htsno:"9903.88.03"}),null);
assert.equal(chapter99Period({...heading,descriptionEn:heading.descriptionEn+" "+heading.descriptionEn}),null);
assert.equal(chapter99Period({...heading,descriptionEn:heading.descriptionEn.replace("June 15","June 16")}),null);
for (const date of ["January 10, 2027", "January 8, 2027", "February 30, 2027", "unavailable"]) {
  const description = heading.descriptionEn.replace("January 9, 2027",date);
  for (const row of [{...heading,description},{...heading,description,descriptionEn:description}]) {
    const changed = new Map(rowsByCode).set(heading.htsno,row);
    const blocked = apply({},subject,changed);
    assertNotExcluded(blocked,date);
    assert.equal(baseRule(blocked).exemptionStatus,"期限待核");
    assertSprayerNotExcluded(applySprayer({},sprayerPart,changed),date);
  }
}

const result = apply();
assertExcluded(result, "The explicitly listed statistical code qualifies");
assert.equal(baseRule(result).exemptionMatchedHts, subject.htsno);
assert.match(baseRule(result).summaryZh, /20\(vvv\)\(iii\)\(8\)/);
assert.equal(baseRule(result).possibleExemptions.length, 0, "Matched exclusions are not still shown as possible");
assert.equal(baseRule(result).exemptionSources.length, 2, "Both scope and extension have official evidence");
assert.equal(subject.general, "3%", "Ordinary duty remains unchanged");
assert.equal(3 + total(result), 15.5, "The total retains 3% ordinary duty and unrelated 12.5%");

const sprayerResult = applySprayer();
assertSprayerExcluded(sprayerResult, "8424.90.9080 is an exact listed USTR exclusion");
assert.equal(sprayerPart.general, "Free", "The USTR exclusion does not change the ordinary Free rate");
assert.equal(total(sprayerResult), 25, "The effective surcharge is 25%, not 50%");
for (const date of ["2024-06-15", "2026-11-09", "2026-11-10", "2026-11-20", "2027-01-09", "2027-01-10T04:59:59Z"]) {
  assertSprayerExcluded(applySprayer({ entryDate: date }), `8424.90.9080 valid entry date: ${date}`);
}
for (const date of ["2024-06-14", "2027-01-10", "2027-01-10T05:00:00Z"]) {
  assertSprayerNotExcluded(applySprayer({ entryDate: date }), `8424.90.9080 outside the legal date interval: ${date}`);
}
for (const origin of ["US", "Vietnam", "Hong Kong", "China or Vietnam", ""]) {
  assertSprayerNotExcluded(applySprayer({ originCountry: origin }), `8424.90.9080 non-China or ambiguous origin: ${origin}`);
}
assertSprayerExcluded(applySprayer({}, { htsno: "8424909080", general: "Free" }), "Unpunctuated 8424.90.9080 matches exactly");
for (const code of ["8424.90.90", "8424.90.90.10", "8424.90.90.20", "8424.90.90.81", "8424.90.90.80other"]) {
  assertSprayerNotExcluded(applySprayer({}, { htsno: code, general: "Free" }), `Never extend the 8424.90.9080 exclusion to a parent, neighbor, or malformed code: ${code}`);
}

for (const date of ["2024-06-15", "2026-11-09", "2026-11-10", "2026-11-20", "2027-01-09", "2027-01-10T04:59:59Z", "2027-01-10T12:59:59+08:00"]) {
  assertExcluded(apply({ entryDate: date }), `Valid entry date: ${date}`);
}
for (const date of ["2024-06-14", "2024-06-15T03:59:59Z", "2027-01-10", "2027-01-10T05:00:00Z", "2027-01-10T13:00:00+08:00"]) {
  assertNotExcluded(apply({ entryDate: date }), `Outside the legal date interval: ${date}`);
}
assertExcluded(apply({ entryDate: "2024-06-15T04:00:00Z" }), "Start uses Eastern daylight time");
assert.equal(normalizeUstrEntryDate("2026-11-09"), "2026-11-09", "Date-only input must not shift into a different day");
assert.equal(normalizeUstrEntryDate("2026-11-10T04:59:59Z"), "2026-11-09");
assert.equal(normalizeUstrEntryDate(new Date("2026-11-10T04:59:59Z")), "2026-11-09");
assert.equal(normalizeUstrEntryDate("20260228"), "2026-02-28");
assert.equal(normalizeUstrEntryDate("2024-02-29"), "2024-02-29");
for (const date of ["", "invalid", "2026-02-29", "2026-09-31", "2026-11-09T12:00:00", "2026-09-31T12:00:00Z", new Date(NaN), null]) {
  assert.equal(normalizeUstrEntryDate(date), "", `Reject invalid or ambiguous date: ${date}`);
  assertNotExcluded(apply({ entryDate: date }), "Invalid entry dates never produce an exemption");
}
assertExcluded(apply({ entryDate: undefined, referenceDate: new Date("2026-11-09T12:00:00Z") }), "Reference date is supported");
assertNotExcluded(apply({ entryDate: "invalid", referenceDate: "2026-09-26" }), "Invalid explicit entry date cannot fall back to a valid reference date");

for (const origin of ["CN", "中国", "china"]) {
  assertExcluded(apply({ originCountry: origin }), `Explicit China origin: ${origin}`);
}
for (const origin of [undefined, "", "US", "Vietnam", "Hong Kong", "China or Vietnam"]) {
  assertNotExcluded(apply({ originCountry: origin }), `Origin does not establish China: ${origin}`);
}
assertExcluded(apply({}, { htsno: "3923.21.0095" }), "Alternate official punctuation matches the same ten digits");
assertExcluded(apply({}, { htsno: "3923210095" }), "Unpunctuated statistical code matches");
for (const code of ["3923.21.00", "3923", "3923.21.00.30", "3923.21.00.96", "3923.21.00.95other", "8516.29.00.90"]) {
  assertNotExcluded(apply({}, { htsno: code }), `Never extend the exclusion to parent or other statistical codes: ${code}`);
}
const fireplace = baseRule(apply({}, { htsno: "8516.29.00.90" })).possibleExemptions[0];
assert.match(fireplace.conditionZh, /55 公斤/);
assert.equal(fireplace.autoExempt, false, "8516.29.00.90 still requires product-level confirmation");
assert.equal(baseRule(apply({}, { htsno: "1234.56.78.90" })).possibleExemptions[0].status, "possible", "Generic conditional exclusions remain available");

assertNotExcluded(apply({}, subject, new Map()), "Missing official headings never auto-exempt");
assertNotExcluded(apply({}, subject, new Map([["9903.88.03", rowsByCode.get("9903.88.03")]])), "Missing exclusion heading never auto-exempts");
assertNotExcluded(apply({}, subject, new Map([["9903.88.69", rowsByCode.get("9903.88.69")]])), "Missing base heading never auto-exempts");
assertNotExcluded(apply({}, subject, rowsByCode, rules.filter((rule) => rule.code !== "9903.88.69")), "The product must actually reference the exclusion heading");
for (const [code, patch] of [
  ["9903.88.03", { description: "Articles the product of China", descriptionEn: "", descriptionZh: "" }],
  ["9903.88.03", { description: "Except as provided in heading 9903.88.690", descriptionEn: "", descriptionZh: "" }],
  ["9903.88.03", { description: "Not an exception: 9903.88.69", descriptionEn: "", descriptionZh: "" }],
  ["9903.88.69", { description: "Articles the product of China", descriptionEn: "", descriptionZh: "" }],
  ["9903.88.69", { description: "Articles the product of China, covered by an exclusion", descriptionEn: "", descriptionZh: "" }],
  ["9903.88.69", { general: "The duty provided in the applicable subheading + 25%" }],
  ["9903.88.69", { general: "" }],
  ["9903.88.69", { htsno: "9903.88.68" }]
]) {
  const altered = new Map(rowsByCode);
  altered.set(code, { ...altered.get(code), ...patch });
  assertNotExcluded(apply({}, subject, altered), `Incomplete or inconsistent official relationship: ${JSON.stringify(patch)}`);
}
const extraBase = apply({}, subject, rowsByCode, [...rules, { code: "9903.88.04", rate: 25, autoApply: true }]);
assert.notEqual(extraBase.find((rule) => rule.code === "9903.88.04").exclusionApplies, true, "Only the implemented base heading may auto-exempt");

const purifier = Object.freeze({ htsno: "8421.39.01.15", general: "Free" });
const purifierRules = Object.freeze([
  Object.freeze({ code: "9903.88.01", group: "301", autoApply: true, rate: 25 }),
  rules[1],
  Object.freeze({ code: "9903.05.31", group: "NEW301", autoApply: true, rate: 12.5 })
]);
const applyPurifier = (overrides = {}, row = purifier, data = rowsByCode, input = purifierRules) =>
  applyChapter99ExclusionRules(input, data, row, { ...context, entryDate: "2026-11-20", ...overrides });
const purifierBase = (result) => result.find((rule) => rule.code === "9903.88.01");
for (const productConditions of [undefined, {}, { airPurifierUnder36kg: false }, { airPurifierUnder36kg: "true" }, { airPurifierUnder36kg: 1 }]) {
  const pending = applyPurifier({ productConditions });
  assert.notEqual(purifierBase(pending).exclusionApplies, true, "HTS alone and truthy non-booleans cannot confirm product facts");
  assert.equal(total(pending), 37.5);
  assert.match(purifierBase(pending).summaryZh, /低于 36 公斤/);
  assert.match(purifierBase(pending).possibleExemptions[0].summaryZh, /20\(vvv\)\(i\)\(13\)/);
  assert.equal(purifierBase(pending).ustrProductCondition.available, true);
}
const confirmed = { productConditions: { airPurifierUnder36kg: true } };
const qualifiedPurifier = applyPurifier(confirmed);
assert.equal(purifierBase(qualifiedPurifier).exclusionApplies, true);
assert.equal(purifierBase(qualifiedPurifier).exemptionMatchedHts, purifier.htsno);
assert.equal(purifierBase(qualifiedPurifier).exemptionValidTo, "2027-01-09");
assert.match(purifierBase(qualifiedPurifier).summaryZh, /低于 36 公斤/);
assert.match(purifierBase(qualifiedPurifier).summaryZh, /9903\.88\.01/);
assert.equal(total(qualifiedPurifier), 12.5, "The independent forced-labor duty is not excluded by 9903.88.69");
for (const entryDate of ["2026-11-09", "2026-11-10", "2027-01-09", "2027-01-10T04:59:59.999Z"]) {
  assert.equal(total(applyPurifier({ ...confirmed, entryDate })), 12.5, `Extended valid date: ${entryDate}`);
}
for (const overrides of [{ originCountry: "Canada" }, { entryDate: "2027-01-10T05:00:00Z" }, { entryDate: "invalid" }, { entryDate: "2024-06-14" }]) {
  const rejected = applyPurifier({ ...confirmed, ...overrides });
  assert.equal(total(rejected), 37.5);
  assert.equal(purifierBase(rejected).ustrProductCondition.available, false);
}
for (const htsno of ["8421.39.01", "8421.39.01.11", "8421.39.01.90", "8421.39.01.15other"]) {
  assert.equal(total(applyPurifier(confirmed, { htsno })), 37.5, `No parent/neighbor/malformed match: ${htsno}`);
}
for (const missingCode of ["9903.88.01", "9903.88.69"]) {
  const incomplete = new Map(rowsByCode);
  incomplete.delete(missingCode);
  assert.equal(total(applyPurifier(confirmed, purifier, incomplete)), 37.5, `Missing official evidence: ${missingCode}`);
}
assert.equal(total(applyPurifier(confirmed, purifier, rowsByCode, purifierRules.filter((rule) => rule.code !== "9903.88.69"))), 37.5);
assert.notEqual(baseRule(apply(confirmed, purifier)).exclusionApplies, true, "The purifier exclusion cannot target the wrong base heading .03");
assert.equal(purifier.general, "Free");
assert.deepEqual(rules, originalRules, "Input rules are not mutated");
assert.deepEqual(sprayerRules, originalSprayerRules, "Sprayer input rules are not mutated");
assert.deepEqual([...rowsByCode], originalRows, "Official rows are not mutated");

// Compare the current HTS index and headings with the enumerated rows in
// USITC Revision 24, Ch. 99 pp. 488, 490–492, 495. No parent-level inference.
const search = JSON.parse(await readFile(new URL("../public/data/hts-search-index.json",import.meta.url),"utf8"));
const allHeadings = new Map(chapter99.value.map(r=>[r.htsno,r]));
const conditions = [
  ["8421390115","01","i",13,/低于 36 公斤/],
  ["8436800090","01","i",18,/动物喂食机械$/],
  ["8436990090","01","i",19,/动物喂食机械的零件/],
  ["8501104020","01","i",25,/永久分相电容.*不超过 16 W/],
  ["8501312000","01","i",27,/大于 37\.5 W.*不超过 74\.6 W.*超过 2 美元.*不超过 30 美元/],
  ["8501514040","01","i",28,/轧制钢机架.*多相交流/],
  ["8536904000","01","i",31,/环形接线端子.*不超过 1,000 V/],
  ["8407909010","02","ii",8,/天然气.*丙烷.*大于 2 升.*不超过 2\.5 升/],
  ["8424899000","02","ii",9,/手动泵.*接近感应泵.*不超过 3 公斤/],
  ["8501106080","02","ii",10,/座椅.*连接电缆.*至少 18\.65 W.*不超过 37\.5 W/],
  ["8504409580","03","iii",53,/气象传感器或气象站显示器/],
  ["8516290090","03","iii",55,/电壁炉.*不超过 55 公斤（含 55 公斤）/],
  ["3913100000","15","iv",9,/海藻酸钠树脂.*9005-38-3/]
];
assert.equal(search.value.filter(r=>conditionalExclusionFor(r.htsno)).length,conditions.length);
for (const [code,suffix,part,item,label] of conditions) {
  const product=search.value.find(r=>r.htsno.replaceAll(".","")===code);
  const condition=conditionalExclusionFor(product.htsno);
  const base="9903.88."+suffix, rate=suffix==="15" ? 7.5 : 25;
  assert.equal(condition.baseCode,base);
  assert.ok(product.additionalDutyCodes.includes(base));
  assert.equal(condition.noteReference,"U.S. note 20(vvv)("+part+")("+item+")");
  assert.match(condition.conditionLabel,label);
  assert.equal(conditionalExclusionFor(code.slice(0,8)),null);
  assert.equal(conditionalExclusionFor(code+"x"),null);
  assert.equal(listedExclusionHeading(code,new Set([base])),"");
  const input=[{...rules[0],code:base,rate},rules[1],rules[2],sprayerRules[2]];
  const yes={[condition.conditionKey]:true};
  const run=(productConditions,extra={},headers=allHeadings)=>
    applyChapter99ExclusionRules(input,headers,product,{...context,productConditions,...extra});
  const approved=run(yes);
  assert.equal(approved[0].exclusionApplies,true,code);
  assert.equal(total(approved),37.5,"Never remove unrelated 232 or new 301 duties");
  assert.ok(approved[0].summaryZh.includes(rate+"% 已排除"));
  assert.ok(approved[0].exemptionSources.some(s=>s.url.endsWith("#page="+condition.htsPage)));
  for (const out of [run(),run({wrong:true}),run({[condition.conditionKey]:"true"}),
    run(yes,{originCountry:"CA"}),run(yes,{entryDate:"2027-01-10"}),run(yes,{entryDate:"2024-06-14"}),
    run(yes,{},new Map(allHeadings).set(base,{...allHeadings.get(base),general:"+ 6%"})),
    run(yes,{},new Map([[base,allHeadings.get(base)]]))]) {
    assert.equal(total(out),37.5+rate,code);
    assert.notEqual(out[0].exclusionApplies,true);
  }
}
console.log("Verified "+conditions.length+" exact product conditions with four independent 301 base headings.");
const matched = search.value.filter(r=>listedExclusionHeading(r.htsno,new Set(r.additionalDutyCodes || [])));
const groups = {};
for (const r of matched) {
  const base = r.additionalDutyCodes.find(c=>listedExclusionHeading(r.htsno,new Set([c])));
  assert.ok(base);
  groups[base] = (groups[base] || 0)+1;
  const digits = r.htsno.replaceAll(".","");
  const split = ["3926909915","3926909920"].includes(digits);
  const start = split ? "2026-07-01" : "2024-06-15";
  const percent = base === "9903.88.15" ? 7.5 : 25;
  const input = [{...rules[0],code:base,rate:percent},rules[1],rules[2]];
  const evaluate = (entryDate,originCountry="China",map=allHeadings)=>
    applyChapter99ExclusionRules(input,map,r,{entryDate,originCountry});
  for (const date of [start,"2027-01-09"]) {
    const out = evaluate(date);
    assert.equal(out[0].exclusionApplies,true,r.htsno);
    assert.equal(out[0].exemptionValidFrom,start);
    assert.ok(out[0].summaryZh.includes(percent+"% 已排除"));
    assert.equal(total(out),12.5);
  }
  for (const out of [evaluate("2027-01-10"),evaluate("2026-11-20","Mexico"),
    evaluate(split ? "2026-06-30":"2024-06-14"),evaluate("bad date"),
    evaluate("2026-11-20","China",new Map([[base,allHeadings.get(base)]])),
    evaluate("2026-11-20","China",new Map(allHeadings).set(base,{...allHeadings.get(base),general:"+ 9%"}))]) {
    assert.notEqual(out[0].exclusionApplies,true,r.htsno);
    assert.equal(total(out),percent+12.5);
  }
  for (const wrong of [digits.slice(0,8),digits+"X",digits+"1"]) {
    assert.equal(listedExclusionHeading(wrong,new Set([base])),"");
  }
  assert.equal(listedExclusionHeading(digits,new Set(["9903.88.04"])),"");
}
assert.deepEqual(groups,{"9903.88.01":3,"9903.88.02":3,"9903.88.03":14,"9903.88.15":9});
for (const code of ["3926909910","5603920090","8421390115"]) {
  assert.equal(listedExclusionHeading(code,new Set(Object.keys(groups))),"");
}
console.log("Passed all 29 current statistical listings, splits, rate and origin guards.");
console.log("USTR 301 exclusion sentinels passed: official listed HTS, origin, inclusive U.S. entry dates, missing-evidence safeguards, unchanged ordinary/other duties, and conditional product exclusions.");
