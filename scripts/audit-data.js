import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildClassificationCandidates } from "../public/description-helper.js";
import { sourceHealth, pendingCodes } from "../public/source-health.js";
import { mpfSchedule, easternDay } from "../public/fee-schedule.js";

import { diffKeys, policyKeys } from "./official-review.js";
import { addItaCases } from "../public/adcvd-scope.js";
import { VALID_TO } from "../public/ustr-301-exclusion-engine.js";

const folder = new URL("../public/data/", import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name + ".json", folder), "utf8"));
import { dueScopes } from "./due-sources.js";
import { inspectFeeds } from "./monitor-health.js";
import { verifySnapshot } from "./monitor-snapshot.js";
import { inspectSources } from "./source-integrity.js";
const manifest = read("manifest");
// Keep freshness checks opt-in so historical regression tests remain usable.
const preflight = process.argv.includes("--preflight");
const manifestAtStart = preflight ? structuredClone(manifest) : null;
if (preflight) {
  const now = Date.now();
  const feeds = inspectFeeds(manifest, now);
  const blockers = feeds.filter(f => f.level === "alert").map(f => f.id + " · " + f.reasons.join("、"));
  const review = feeds.filter(f => f.level === "review").map(f => f.id);
  console.log("本地快照预检", new Date(now).toISOString(), "来源", feeds.length, "待复核", review.length, review.join("、"));
  blockers.push(...verifySnapshot(manifest, read, now));
  const cache = read("translations");
  const synced = id => manifest.sources.find(s => s.id === id)?.state?.lastSyncAt;
  if (!manifest.htsFetchedAt || manifest.htsFetchedAt !== synced("htsStatus") ||
      cache.sourceGeneratedAt !== manifest.htsFetchedAt)
    blockers.push("中文词库与 HTS 全量快照版本不符");
  if (!cache.generatedAt || cache.generatedAt !== synced("translations"))
    blockers.push("中文词库时间与清单不一致");
  if (blockers.length) throw new Error("本地快照预检未通过\n" + blockers.join("\n"));
}
const integrity = inspectSources(manifest);
const late = dueScopes(manifest, Date.parse(manifest.generatedAt) + 48 * 3600000);
for (const key of ["hts","policyRules","section232","adcvd","epaFlags","fdaFlags","section122","cotton"]) assert.ok(late.includes(key));
assert.equal(late.filter(scope=>scope==="translations").length,1,"Scheduled refresh must include exactly one translation batch");
for (const source of manifest.sources) {
  const check = integrity[source.id];
  assert.ok(check, "Missing validation for " + source.id);
  assert.equal(check.invalid, 0, source.id + " contains invalid data");
  const pending = pendingCodes(check);
  if (pending.length) console.warn("::warning::" + source.id + " HTS review: " + pending.join(", "));
  source.audit = check;
}
const stats = manifest.counts;
const index = read("hts-search-index").value;
const keys = row => JSON.stringify([row.htsno, row.general, row.special, row.other, row.additionalDutyCodes]);
let total = 0;
let cursor = 0;
for (const [chapter] of manifest.chapters) {
  const data = read("chapters/" + chapter);
  const rows = data.value;
  if (preflight) {
    // Chapter 91 includes extra reporting numbers derived from statistical note 1.
    const derived = chapter === "91" ? rows.filter(row => row.derivedFromChapterNote).length : 0;
    assert.equal(data.chapter, chapter, "Chapter file mismatch for " + chapter);
    assert.equal(data.count, rows.length - derived, "Unexpected source row count for " + chapter);
  }
  total += rows.length;
  for (const { row } of buildClassificationCandidates(rows)) {
    if (row.htsno) assert.equal(keys(index[cursor++]), keys(row), "Search disagrees with chapter for " + row.htsno);
  }
  if (chapter === "99") assert.deepEqual(read("chapter99").value, rows);
}
assert.equal(cursor, index.length);
assert.equal(cursor, stats.searchRows);
assert.equal(total, stats.htsRows);
const vehicles = read("section232-vehicle-parts").lists.reduce((sum, list) => sum + list.codes.length, 0);
const checks = {
  chapter99Rows: read("chapter99").value.length,
  section232VehiclePartRows: vehicles,
  section232Rows: read("section232").entries.length + vehicles,
  section122Rows: read("section122-exclusions").codes.length,
  cottonRows: read("cotton").rows.length,
  adcvdRows: read("adcvd").entries.length,
  chinaTariffs301Rows: read("china-tariffs-301").entries.length,
  policyRuleRows: read("policy-rules").rules.length,
  forcedLabor301Rows: read("forced-labor-301").chapter99Rows.length,
  forcedLaborExemptionCodes: read("forced-labor-exemptions").statistics.exactExclusionCodes,
  epaFlagCodes: Object.keys(read("epa-flags").codes).length,
  fdaFlagCodes: Object.keys(read("fda-flags").codes).length,
  translations: Object.keys(read("translations").values).length
};
for (const [key, count] of Object.entries(checks)) {
  assert(count > 0, key + " is empty");
  assert.equal(count, stats[key], key + " differs from manifest");
}
const ids = new Set(manifest.sources.map(source => source.id));
for (const id of ["htsStatus", "chapter99", "chinaTariffs301", "policyRules", "forcedLabor301",
  "forcedLaborExemptions", "section122", "section232", "cotton", "adcvdOfficial", "adcvdLocal", "epaFlags", "fdaFlags", "translations"]) {
  assert(ids.has(id), "Missing source " + id);
}
for (const source of manifest.sources) {
  const health = sourceHealth(source);
  console.log(source.id, health.status, health.version, health.notes);
}
const review = read("source-review");
const ita = read("ita-cases");
const annex = read("annex-ii-official");
assert.equal(review.checks.adcvd.count, ita.cases.length);
assert.equal(review.checks.section122.count, Object.keys(annex.rows).length);
assert.equal(new Set(ita.cases.map(r => r.case)).size, ita.cases.length);
assert(ita.cases.length > 0 && ita.candidateCount >= ita.cases.length);
for (const record of ita.cases) {
  if (record.unparsedNumbers) {
    assert.equal(record.unparsedNumbers.length,record.unparsed);
    assert.ok(record.unparsedNumbers.every(s=>typeof s==="string" && s.length<=64));
  }
  assert.match(record.case, /^[AC]-570-\d{3}$/);
  assert(record.codes.length || record.prefixes?.length);
  assert((record.prefixes || []).every(code => /^\d{8}$/.test(code)));
  assert(record.codes.every(code => /^\d{10}$/.test(code)));
}
const sample = ita.cases.find(r => r.codes.length);
const exact = addItaCases(sample.codes[0], [], ita);
assert(exact.some(row => row.caseNumbers.includes(sample.case)));
assert.deepEqual(addItaCases(sample.codes[0], exact, ita), exact, "Duplicate ITA cases");
assert.equal(annex.rows["08059001"].condition, "Ex");
assert.equal(annex.rows["98180007"].condition, "Aircraft");
assert.deepEqual(annex.comparison, diffKeys(read("section122-exclusions").codes, Object.keys(annex.rows)));
for (const [key, check] of Object.entries(review.checks)) {
  if (check.failedAt) console.warn("::warning::Official reference check failed: " + key);
}
const policy = await policyKeys(["hts", "section232", "forcedLaborExemptions"]);
for (const rows of Object.values(policy)) assert(rows.length && !rows.some(value => /undefined|\[object/.test(value)));
assert.deepEqual(diffKeys(["a", "a", "b"], ["a", "c"]), {added:["c"], removed:["b"]});
assert.equal(review.verified301Through, VALID_TO);
if (review.checks.ustr301?.notices?.length) console.warn("::warning::New USTR exclusion notice to review.");
if (!review.chapter99PeriodAgrees || review.chapter99Through !== VALID_TO) console.warn("::warning::Chapter 99 differs from the verified exclusion deadline.");
if (Date.parse(VALID_TO) - Date.parse(easternDay()) <= 30 * 86400000) {
  console.warn("::warning::Review USTR 9903.88.69 exclusion deadline " + VALID_TO);
}
console.log("ITA cases", ita.cases.length, "Annex II rows", review.checks.section122.count);
const current = mpfSchedule(easternDay());
if (!current || Date.parse(current.through) - Date.now() < 60 * 86400000) {
  console.warn("::warning::Check CBP fiscal-year notice for formal MPF class 499.");
}
if (preflight) assert.deepEqual(read("manifest"), manifestAtStart, "核对过程中本地清单发生变化，请重新预检");
console.log("Integrity checks passed:", manifest.chapters.length, "chapters,", total, "rows,", cursor, "search records,", ids.size, "sources.");
