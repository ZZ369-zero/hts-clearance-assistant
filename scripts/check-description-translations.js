import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  getDeterministicDescriptionZh,
  getPreferredDescriptionZh,
  isUsableChineseDescription
} from "../public/description-helper.js";

import { lookupGlossary } from "./description-glossary.js";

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

console.log(`Description translation checks passed (${Object.keys(cache.values || {}).length} cached descriptions).`);
