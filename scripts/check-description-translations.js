import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  getDeterministicDescriptionZh,
  getPreferredDescriptionZh,
  isUsableChineseDescription
} from "../public/description-helper.js";

import { loadFixedTranslations, lookupGlossary } from "./description-glossary.js";

assert.match(lookupGlossary("If entered during the period from November 15 in any year to the last day of the following February, inclusive"), /11月15日至次年2月最后一天/);
assert.match(lookupGlossary("If entered during the period from March 1 to July 14, inclusive, or the period from September 1 to November 14, inclusive, in any year"), /3月1日至7月14日或9月1日至11月14日/);
assert.match(lookupGlossary("If entered for consumption during the period from May 1 to August 31, Inclusive, in any year"), /申报进口供消费/);
assert.match(lookupGlossary("If entered during the effective period of safeguards based upon value"), /保障措施/);
assert.equal(lookupGlossary("If entered during the period from February 30 to May 1, inclusive, in any year"), "");
assert.equal(lookupGlossary("If entered during the period from March 1 to June 30, inclusive, in any year except 2027"), "");
assert.equal(lookupGlossary("Goods provided for in subheading 0402.10.50 or 0402.21.25 subject to the quantitative limits specified in U.S. note 11 to this subchapter"),
  "归入子目0402.10.50或0402.21.25且受本分章美国注释11规定数量限制的货物");
assert.equal(lookupGlossary("Goods provided for in subheading 0402.10.50 or 0402.21 subject to the quantitative limits specified in U.S. note 11 to this subchapter"), "");
assert.match(lookupGlossary("Having shanks or threads with a diameter of 6 mm or more"), /6毫米及以上/);

const fixed = await loadFixedTranslations();
const note15 = "Described in general note 15 of the tariff schedule and entered pursuant to its provisions";
assert.doesNotMatch(fixed(note15),/糖食/);
assert.match(getPreferredDescriptionZh({htsno:"1704.90.52.00",description:note15}),/糖食/);
assert.equal(fixed("Dust collection and air purification equipment:"),"除尘及空气净化设备");
assert.equal(fixed("Dust collection and air purification equipment, except parts:"),"");
assert.equal(fixed("Fixed focus:"),"固定焦点的");
assert.equal(fixed("Open woven fabrics of a width exceeding 30 cm:"), "宽度超过30厘米的网眼机织物：");
assert.equal(fixed("Open woven fabrics of a width exceeding 35 cm:"), "");
assert.equal(fixed("Of man-made fibers (659)"), "化学纤维制（659）");
assert.equal(fixed("Of man-made fibers (658)"), "");
const yttrium = "Yttrium bearing materials and compounds containing by weight more than 19 percent but less than 85 percent yttrium oxide equivalent";
assert.match(lookupGlossary(yttrium), /超过19%但低于85%/);
assert.equal(lookupGlossary(yttrium.replace("less than", "not over")), "");
assert.equal(lookupGlossary(yttrium.replace("19", "20")), "");
assert.match(lookupGlossary("Parts and accessories of the motor vehicles of headings 8701 to 8705:"),/8701至8705/);
assert.equal(lookupGlossary("Parts and accessories of the motor vehicles of headings 8701 to 8706:"),"");
for (const en of ["Other","Other:","Other :"]) assert.ok(isUsableChineseDescription("其他：",en));
for (const en of ["Fixed focus:","Other chemicals:","Dust collection and air purification equipment:"]) {
  assert.equal(isUsableChineseDescription("其他：",en),false);
  assert.equal(isUsableChineseDescription("其它",en),false);
}
assert.equal(isUsableChineseDescription("混合物 two 及以上无机化合物：","Mixtures of two or more inorganic compounds:"),false);
assert.equal(isUsableChineseDescription("化学品/专用化合物：arbitrary unrelated content","Other chemicals:"),false);
assert.equal(isUsableChineseDescription("III. 非金属的卤化物或硫化物","III. HALOGEN OR SULFUR COMPOUNDS OF NONMETALS"),true);
for (const text of ["not more than", "not over", "over", "more than"]) {
  const description = "Sodium, containing "+text+" 200 ppm of calcium (CAS No. 7440-23-5)";
  const structured = getDeterministicDescriptionZh({description});
  assert.ok(structured.includes((text.startsWith("not") ? "不超过" : "超过")+" 200 ppm"));
  assert.doesNotMatch(structured,/not 超过/);
  assert.ok(isUsableChineseDescription(structured,description));
  assert.equal(isUsableChineseDescription(structured,description.replace("200","300")),false);
}

const knownCases = [
  ["8501", "Electric motors and generators (excluding generating sets):", "电动机和发电机（不包括发电机组）："],
  ["", "Other AC motors, multi-phase:", "其他多相交流电动机："],
  ["8501.52", "Of an output exceeding 750 W but not exceeding 75 kW:", "输出功率超过750瓦但不超过75千瓦："],
  ["8501.52.40.00", "Exceeding 750 W but not exceeding 14.92 kW", "输出功率超过750瓦但不超过14.92千瓦。"],
  ["", "Brushless", "无刷式。"]
];

for (const [htsno, description, expected] of knownCases) {
  assert.equal(getPreferredDescriptionZh({ htsno, description }), expected);
}

assert.equal(isUsableChineseDescription("电机及发生器（不包括 generating 套装）"), false);
assert.equal(isUsableChineseDescription("中文辅助生成中..."), false);
assert.equal(isUsableChineseDescription("马："), true);
assert.equal(
  getDeterministicDescriptionZh({ description: "Dimethyl sulfide (DMS) (CAS No. 75-18-3)" }),
  "化学品/专用化合物：Dimethyl sulfide (DMS) (CAS号 75-18-3)"
);

const cache = JSON.parse(await readFile(new URL("../public/data/translations.json", import.meta.url), "utf8"));
for (const [description, translation] of Object.entries(cache.values || {})) {
  assert.ok(description, "Translation cache contains an empty English description.");
  assert.ok(
    isUsableChineseDescription(translation, description),
    `Translation cache contains an unverified value: ${description} -> ${translation}`
  );
  assert.ok(
    ["curated", "github-models", "local-glossary"].includes(cache.methods?.[description])
      || String(cache.methods?.[description] || "").startsWith("deterministic:")
      || String(cache.methods?.[description] || "").startsWith("copilot-cli:"),
    `Translation cache is missing a valid method: ${description}`
  );
}

assert.equal(cache.coverage.cachedDescriptions,Object.keys(cache.values).length);
assert.equal(cache.coverage.pendingDescriptions+cache.coverage.cachedDescriptions,cache.coverage.totalDescriptions);
for (const key of ["Dust collection and air purification equipment:", "Filtering or purifying machinery and apparatus for gases:",
  "Fitted with fittings or made up into articles", "Fixed focus:", "Of man-made fibers (659)",
  "Open woven fabrics of a width exceeding 30 cm:"]) {
  if (Object.hasOwn(cache.values,key)) assert.equal(cache.values[key], fixed(key));
}
console.log(`Description translation checks passed (${Object.keys(cache.values || {}).length} cached descriptions).`);
