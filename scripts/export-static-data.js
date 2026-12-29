import { feedMinutes } from "../public/source-health.js";
import { isDeepStrictEqual } from "node:util";
import { needsFullCheck, sameMapping } from "./hts-refresh.js";
import { refreshGroup } from "./sync-isolation.js";
import { inspectSources } from "./source-integrity.js";
import { policyKeys, updateReview } from "./official-review.js";
import { execFile, spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  buildClassificationCandidates,
  getDeterministicDescriptionZh,
  getExactDescriptionZh,
  getPreferredDescriptionZh,
  isUsableChineseDescription
} from "../public/description-helper.js";
import { buildLegacyForcedLabor301Snapshot, buildPolicyRulesSnapshot } from "./policy-rule-monitor.js";
import { lookupGlossary } from "./description-glossary.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "public");
const dataDir = path.join(publicDir, "data");
const chaptersDir = path.join(dataDir, "chapters");
const port = Number(process.env.STATIC_EXPORT_PORT || 4183);
const baseUrl = process.env.STATIC_EXPORT_BASE_URL || `http://127.0.0.1:${port}`;
const scope = getArgValue("--scope") || process.env.STATIC_EXPORT_SCOPE || "all";
const now = new Date().toISOString();
const forcedLabor301SourceUrl = "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887";
const chinaTariffs301SourceUrl = "https://hts.usitc.gov/reststop/file?filename=China+Tariffs&release=currentRelease";
const execFileAsync = promisify(execFile);

const syncSourceConfig = {
  hts: {
    ids: ["htsStatus", "chapter99", "chinaTariffs301"],
    minutes: feedMinutes.htsStatus
  },
  policyRules: {
    ids: ["policyRules"],
    minutes: feedMinutes.policyRules
  },
  forcedLabor301: {
    ids: ["forcedLabor301"],
    minutes: feedMinutes.forcedLabor301
  },
  forcedLaborExemptions: {
    ids: ["forcedLaborExemptions"],
    minutes: feedMinutes.forcedLaborExemptions
  },
  section122: {
    ids: ["section122"],
    minutes: feedMinutes.section122
  },
  section232: {
    ids: ["section232"],
    minutes: feedMinutes.section232
  },
  cotton: {
    ids: ["cotton"],
    minutes: feedMinutes.cotton
  },
  adcvd: {
    ids: ["adcvdOfficial", "adcvdLocal"],
    minutes: feedMinutes.adcvdOfficial
  },
  epaFlags: {
    ids: ["epaFlags"],
    minutes: feedMinutes.epaFlags
  },
  fdaFlags: {
    ids: ["fdaFlags"],
    minutes: feedMinutes.fdaFlags
  },
  translations: {
    ids: ["translations"],
    minutes: feedMinutes.translations
  }
};

const sourceLabels = {
  htsStatus: ["USITC HTS version", "USITC HTS", "Official HTS release and revision information.", "https://hts.usitc.gov/"],
  chapter99: ["Chapter 99 additional duties", "USITC HTS Chapter 99", "301, 122, 232 and other Chapter 99 rows.", "https://hts.usitc.gov/reststop/exportList?from=9900&to=9999&format=JSON&styles=false"],
  chinaTariffs301: ["China 301 HTS mapping", "USITC China Tariffs", "USITC China Tariffs PDF mapped into searchable HTS rows, with sentinel checks for query hit coverage.", chinaTariffs301SourceUrl],
  policyRules: ["Policy duty monitor", "USTR / CBP / Federal Register", "Automatically monitors new and expired policy duty rules.", "https://www.federalregister.gov/api/v1/documents.json"],
  forcedLabor301: ["New 301 forced labor duty", "CBP Section 301 Forced Labor Import Duties", "Compatibility snapshot derived from policy-rules.json for 9903.05.31.", forcedLabor301SourceUrl],
  forcedLaborExemptions: ["新301排除清单", "CBP Forced Labor HTS List", "解析9903.05.85-9903.05.92排除规则，统计有效、到期、精确HTS及条件类项目。", forcedLabor301SourceUrl],
  section122: ["122 Annex II exclusions", "White House Section 122 Annex II", "Section 122 Annex II HTS exclusion prefixes used to avoid applying 9903.03.01 to excluded goods.", "https://www.whitehouse.gov/wp-content/uploads/2026/02/2026Section122.prc_.ANNEX2_.Final_.pdf"],
  section232: ["232 金属、车辆与木制品清单", "CBP / GovDelivery Section 232 HTS Lists", "CBP 金属、汽车零部件、中重型车辆零部件和木制品官方清单。", "https://www.cbp.gov/trade/programs-administration/trade-remedies"],
  cotton: ["Cotton Import Assessment", "eCFR 7 CFR 1205", "Cotton import assessment table.", "https://www.ecfr.gov/current/title-7/subtitle-B/chapter-XI/part-1205/subpart-ECFR80efc31412f8612"],
  adcvdOfficial: ["AD/CVD official ACCESS", "ITA ACCESS AD/CVD", "Official ACCESS status monitor.", "https://access.trade.gov/adcvd"],
  adcvdLocal: ["AD/CVD HTS match dataset", "Local AD/CVD data snapshot", "HTS match snapshot used by the static site.", "https://access.trade.gov/adcvd"],
  epaFlags: ["EPA ACE EP3/EP5 HTS flags", "EPA / CustomsInfo public OGA lists", "EPA EP3 vehicle/engine and EP5 pesticide/device exact HTS filing prompts.", "https://www.epa.gov/importing-exporting"],
  fdaFlags: ["FDA FD1-FD4 HTS flags", "FDA / CustomsInfo public OGA lists", "FDA flag meanings and exact HTS code lists used for FD1-FD4 entry prompts.", "https://www.fda.gov/industry/import-basics/harmonized-tariff-schedule-and-fd-flags"],
  translations: ["商品中文描述缓存", "本地词库与 GitHub Copilot", "中文供参考。已收录的本地译文仍需复核，归类以英文原文为准。", ""]
};

const section232WoodProductsSourceUrl = "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/3f69699";

import { china301Note20gSeatingOverrides } from "./note20g.js";

const section232WoodProductEntries = [
  ...[
    "4403.11.00",
    "4403.21.01",
    "4403.22.01",
    "4403.23.01",
    "4403.24.01",
    "4403.25.01",
    "4403.26.01",
    "4403.99.01",
    "4406.11.00",
    "4406.91.00",
    "4407.11.00",
    "4407.12.00",
    "4407.13.00",
    "4407.14.00",
    "4407.19.00"
  ].map((displayHts) => ({
    chapter99: "9903.76.01",
    hts: normalizeStaticHtsDigits(displayHts),
    displayHts,
    context: "Softwood timber and lumber products, as provided for in U.S. note 37 to Chapter 99.",
    headingGroup: "9903.76.01",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: section232WoodProductsSourceUrl
  })),
  ...["9401.61.4011", "9401.61.4031", "9401.61.6011", "9401.61.6031"].map((displayHts) => ({
    chapter99: "9903.76.02",
    hts: normalizeStaticHtsDigits(displayHts),
    displayHts,
    context: "Upholstered wooden furniture products, as provided for in U.S. note 37 to Chapter 99.",
    headingGroup: "9903.76.02",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: section232WoodProductsSourceUrl
  })),
  ...["9403.40.9060", "9403.60.8093", "9403.91.0080"].flatMap((displayHts) => ([
    {
      chapter99: "9903.76.03",
      hts: normalizeStaticHtsDigits(displayHts),
      displayHts,
      context: "Completed kitchen cabinets and vanities and their parts, as provided for in U.S. note 37 to Chapter 99.",
      headingGroup: "9903.76.03",
      source: "CBP Timber and Lumber Section 232 HTS List",
      sourceUrl: section232WoodProductsSourceUrl
    },
    {
      chapter99: "9903.76.04",
      hts: normalizeStaticHtsDigits(displayHts),
      displayHts,
      context: "Products other than completed kitchen cabinets and vanities and their parts, as provided for in U.S. note 37 to Chapter 99.",
      headingGroup: "9903.76.04",
      source: "CBP Timber and Lumber Section 232 HTS List",
      sourceUrl: section232WoodProductsSourceUrl
    }
  ])),
  ...["9903.76.20", "9903.76.21", "9903.76.22", "9903.76.23", "9903.76.24"].flatMap((chapter99) =>
    ["9401.61.4011", "9401.61.4031", "9401.61.6011", "9401.61.6031", "9403.40.9060", "9403.60.8093", "9403.91.0080"].map((displayHts) => ({
      chapter99,
      hts: normalizeStaticHtsDigits(displayHts),
      displayHts,
      context: `Country-specific wood products branch ${chapter99}, as provided for in U.S. note 37 to Chapter 99.`,
      headingGroup: chapter99,
      source: "CBP Timber and Lumber Section 232 HTS List / USITC Chapter 99",
      sourceUrl: section232WoodProductsSourceUrl
    }))
  )
];

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  await mkdir(chaptersDir, { recursive: true });

  let server = null;
  if (!process.env.STATIC_EXPORT_BASE_URL) {
    server = await startServer();
  }

  try {
    await waitForServer();
    const manifest = await readJsonSafe(path.join(dataDir, "manifest.json"), {
      generatedAt: "",
      chapters: [],
      release: null,
      counts: {},
      sources: []
    });
    const selected = expandScope(scope);
    const previousCounts = { ...manifest.counts };
    const previousPolicies = await policyKeys(selected).catch(error => {
      if (error.code !== "ENOENT") throw error;
      console.warn("No complete prior policy snapshot available for comparison.");
      return {};
    });
    console.log(`Static export scope: ${selected.join(", ")}`);

    const feeds = {
      hts: [exportHts, "chapters", "hts-search-index.json", "chapter99.json", "china-tariffs-301.json"],
      policyRules: [exportPolicyRules, "policy-rules.json"],
      forcedLabor301: [exportForcedLabor301, "forced-labor-301.json"],
      forcedLaborExemptions: [exportForcedLaborExemptions, "forced-labor-exemptions.json"],
      section122: [exportSection122, "section122-exclusions.json"],
      section232: [exportSection232, "section232.json", "section232-vehicle-parts.json"],
      cotton: [exportCotton, "cotton.json"],
      adcvd: [exportAdCvd, "adcvd.json"],
      epaFlags: [exportEpaFlags, "epa-flags.json"],
      fdaFlags: [exportFdaFlags, "fda-flags.json"],
      translations: [exportTranslations, "translations.json"]
    };
    for (const [name, [refresh, ...files]] of Object.entries(feeds)) {
      if (!selected.includes(name)) continue;
      const ids = syncSourceConfig[name].ids;
      const error = await refreshGroup({ root: dataDir, files, manifest, refresh,
        validate(next) {
          for (const [key, count] of Object.entries(previousCounts)) {
            if (count > 0 && next.counts[key] < count * 0.8) throw Error("Unexpected drop over 20% in " + key);
          }
          if (name === "hts" && (!next.release?.description || manifest.chapters.some(([old]) =>
            !next.chapters.some(([current]) => current === old))))
            throw Error("Missing release or incomplete HTS chapters");
          if (name === "adcvd" && next.sources.find(s => s.id === "adcvdOfficial")?.state.status === "error")
            throw Error("ACCESS site unavailable");
        }
      });
      if (error) {
        console.warn("::warning::" + name + " failed twice, retaining previous snapshot");
        for (const id of ids) {
          const source = manifest.sources.find(s => s.id === id);
          if (!source?.state?.lastSyncAt) throw error;
          Object.assign(source.state, { status: "error", message: "两次更新失败，沿用上次数据，下轮重试" });
        }
      }
    }
    if (selected.some(name => name !== "translations")) await updateReview(selected, previousPolicies, false,
      manifest.sources.find(s=>s.id==="htsStatus")?.state.status === "ok", manifest.release?.name);
    manifest.failedSources = manifest.sources.filter(s => s.state.status === "error").map(s => s.id);
    manifest.generatedAt = now;
    manifest.staticMode = true;
    manifest.scope = selected;
    manifest.sources = mergeSources(manifest.sources || [], selected, manifest.counts || {});
    manifest.integrity = inspectSources(manifest);
    for (const key of ["htsRows","chapter99Rows","chinaTariffs301Rows","section232Rows","adcvdRows","epaFlagCodes","fdaFlagCodes","cottonRows"]) {
      if (previousCounts[key] && manifest.counts[key] < previousCounts[key] * 0.8)
        throw Error("Unexpected drop over 20% in " + key + ". Verify the source before publishing.");
    }
    await writeJson(path.join(dataDir, "manifest.json"), manifest);
  } finally {
    if (server) {
      server.kill("SIGTERM");
    }
  }
}

async function exportHts(manifest) {
  console.log("Exporting HTS release, chapters and search index...");
  const [status, chaptersData] = await Promise.all([
    fetchJson("/api/status?refresh=1"),
    fetchJson("/api/chapters")
  ]);
  const quick = process.argv.includes("--check-release") &&
    !needsFullCheck(manifest, status, chaptersData.chapters);
  const previous = quick ? await readJsonSafe(path.join(dataDir, "china-tariffs-301.json"), null) : null;
  const chinaTariffs301 = await exportChinaTariffs301Snapshot(manifest);
  const chinaTariffs301Map = buildChinaTariffs301Map(chinaTariffs301);
  const chinaTariffs301Diagnostics = {
    expectedRows: 0,
    appliedRows: 0,
    anomalies: []
  };

  if (quick && sameMapping(previous, chinaTariffs301)) {
    const latest = await fetchJson("/api/chapter?chapter=99&refresh=1");
    const saved = await readJsonSafe(path.join(dataDir, "chapter99.json"), null);
    if (latest.value?.length && saved?.value?.length) {
      mergeChinaTariffs301IntoRows(latest.value, chinaTariffs301Map, chinaTariffs301Diagnostics);
      if (isDeepStrictEqual(latest.value, saved.value)) {
        const get = id => manifest.sources.find(s => s.id === id).state.detail;
        setSourceState(manifest, "htsStatus", { checkMode: "unchanged", fetchedAt: manifest.htsFetchedAt });
        setSourceState(manifest, "chapter99", { fetchedAt: now, count: latest.value.length });
        const old = get("chinaTariffs301");
        finalizeChinaTariffs301SourceState(manifest, chinaTariffs301, {
          expectedRows: old.expectedRows, appliedRows: old.appliedRows, anomalies: []
        });
        console.log("Verified unchanged HTS release, Chapter 99 and 301. Keeping full download timestamp.");
        return;
      }
      Object.assign(chinaTariffs301Diagnostics, { expectedRows: 0, appliedRows: 0, anomalies: [] });
    }
  }
  manifest.release = status.release || null;
  manifest.htsFetchedAt = status.fetchedAt || now;
  manifest.chapters = chaptersData.chapters || [];

  const searchRows = [];
  let totalRows = 0;
  await rm(chaptersDir, { recursive: true, force: true });
  await mkdir(chaptersDir, { recursive: true });

  for (const [chapter] of manifest.chapters) {
    const data = await fetchJson(`/api/chapter?chapter=${encodeURIComponent(chapter)}&refresh=1`);
    const rows = data.value || [];
    if (!Array.isArray(rows) || !rows.length) throw Error("Empty HTS chapter " + chapter);
    mergeChinaTariffs301IntoRows(rows, chinaTariffs301Map, chinaTariffs301Diagnostics);
    totalRows += rows.length;
    await writeJson(path.join(chaptersDir, `${chapter}.json`), data);
    for (const { row } of buildClassificationCandidates(rows)) {
      if (row.htsno) {
        searchRows.push(row);
      }
    }
    console.log(`  chapter ${chapter}: ${rows.length}`);
  }

  const confirmed = await fetchJson("/api/status?refresh=1");
  if (!isDeepStrictEqual(confirmed.release, manifest.release)) throw Error("HTS release changed during export");
  const searchIndex = {
    generatedAt: now,
    count: searchRows.length,
    value: searchRows
  };
  await writeJson(path.join(dataDir, "hts-search-index.json"), searchIndex);
  validateChinaTariffs301SearchCoverage(searchRows, chinaTariffs301, chinaTariffs301Diagnostics);

  const chapter99Path = path.join(chaptersDir, "99.json");
  const chapter99 = await readJsonSafe(chapter99Path, { value: [] });
  await writeJson(path.join(dataDir, "chapter99.json"), {
    generatedAt: now,
    count: chapter99.value?.length || 0,
    value: chapter99.value || []
  });

  manifest.counts = {
    ...(manifest.counts || {}),
    htsRows: totalRows,
    searchRows: searchRows.length,
    chapter99Rows: chapter99.value?.length || 0
  };
  setSourceState(manifest, "htsStatus", { checkMode: "full", count: 1, release: getReleaseLabel(status.release), fetchedAt: status.fetchedAt || now });
  setSourceState(manifest, "chapter99", { count: chapter99.value?.length || 0, fetchedAt: now });
  finalizeChinaTariffs301SourceState(manifest, chinaTariffs301, chinaTariffs301Diagnostics);
}

async function exportChinaTariffs301Snapshot(manifest) {
  const snapshotPath = path.join(dataDir, "china-tariffs-301.json");
  const previous = await readJsonSafe(snapshotPath, null);
  let snapshot;

  try {
    const pythonCommand = process.env.PYTHON || "python";
    const parserPath = path.join(__dirname, "parse-china-tariffs-301.py");
    const result = await execFileAsync(pythonCommand, [parserPath], {
      cwd: rootDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8"
      },
      maxBuffer: 24 * 1024 * 1024,
      timeout: 4 * 60 * 1000
    });
    snapshot = JSON.parse(result.stdout);
  } catch (error) {
    if (!previous?.entries?.length) {
      snapshot = {
        generatedAt: now,
        sourceName: "USITC China Tariffs",
        sourceUrl: chinaTariffs301SourceUrl,
        count: 0,
        mappedPrefixes: 0,
        entries: [],
        byHts: {},
        warning: error.message
      };
    } else {
      console.warn(`USITC China Tariffs export failed, keeping previous snapshot: ${error.message}`);
      snapshot = {
        ...previous,
        generatedAt: previous.generatedAt || now,
        retainedPreviousRows: true,
        warning: error.message
      };
    }
  }

  applyChina301Note20gSnapshotOverrides(snapshot);
  await writeJson(snapshotPath, snapshot);
  manifest.counts = {
    ...(manifest.counts || {}),
    chinaTariffs301Rows: snapshot.count || snapshot.entries?.length || 0
  };
  return snapshot;
}

function applyChina301Note20gSnapshotOverrides(snapshot) {
  if (!snapshot) {
    return;
  }
  snapshot.byHts = snapshot.byHts || {};
  snapshot.entries = Array.isArray(snapshot.entries) ? snapshot.entries : [];

  for (const rule of china301Note20gSeatingOverrides) {
    const codes = normalizeChina301Codes(snapshot.byHts[rule.prefix]);
    if (!codes.includes(rule.code)) {
      snapshot.byHts[rule.prefix] = [...new Set([...codes, rule.code])].sort();
    }
    const hasEntry = snapshot.entries.some((entry) =>
      normalizeStaticHtsDigits(entry.hts || entry.displayHts) === rule.prefix
      && normalizeChina301Code(entry.chapter99) === rule.code
    );
    if (!hasEntry) {
      snapshot.entries.push({
        hts: rule.prefix,
        displayHts: formatStaticHts(rule.prefix),
        chapter99: rule.code,
        sourcePage: "USITC Chapter 99 note 20(g) override",
        exclusions: rule.exclude || []
      });
    }
  }

  const existingSentinels = new Set((snapshot.sentinels || [])
    .map((item) => `${normalizeStaticHtsDigits(item.exampleHts || item.hts)}|${normalizeChina301Code(item.chapter99)}`));
  const overrideSentinels = china301Note20gSeatingOverrides
    .flatMap((rule) => [
      {
        hts: rule.prefix,
        displayHts: formatStaticHts(rule.prefix),
        exampleHts: rule.sentinel,
        chapter99: rule.code,
        expected: "include",
        note: `Chapter 99 note 20(g) inclusion override; exclusions: ${(rule.exclude || []).join(", ")}`
      },
      ...((rule.exclude || []).slice(0, 1).map((excluded) => ({
        hts: rule.prefix,
        displayHts: formatStaticHts(rule.prefix),
        exampleHts: excluded,
        chapter99: rule.code,
        expected: "exclude",
        note: `Chapter 99 note 20(g) exclusion sentinel for ${formatStaticHts(excluded)}`
      })))
    ])
    .filter((item) => !existingSentinels.has(`${normalizeStaticHtsDigits(item.exampleHts)}|${normalizeChina301Code(item.chapter99)}`));
  snapshot.sentinels = [...(snapshot.sentinels || []), ...overrideSentinels];
  snapshot.count = snapshot.entries.length;
  snapshot.mappedPrefixes = Object.keys(snapshot.byHts).length;
}

function buildChinaTariffs301Map(snapshot) {
  const map = new Map();
  const byHts = snapshot?.byHts || {};
  for (const [hts, codes] of Object.entries(byHts)) {
    const digits = normalizeStaticHtsDigits(hts);
    const values = normalizeChina301Codes(codes);
    if (digits && values.length) {
      map.set(digits, values);
    }
  }

  for (const entry of snapshot?.entries || []) {
    const digits = normalizeStaticHtsDigits(entry.hts || entry.displayHts);
    const code = normalizeChina301Code(entry.chapter99);
    if (!digits || !code) {
      continue;
    }
    map.set(digits, [...new Set([...(map.get(digits) || []), code])].sort());
  }
  return map;
}

function mergeChinaTariffs301IntoRows(rows, chinaTariffs301Map, diagnostics) {
  for (const row of rows || []) {
    if (!row?.htsno) {
      continue;
    }
    const expectedCodes = applyKnownStaticChina301Overrides(row, getChinaTariffs301CodesForRow(row.htsno, chinaTariffs301Map));
    if (expectedCodes.length) {
      diagnostics.expectedRows += 1;
      const previousCodes = new Set(row.additionalDutyCodes || []);
      row.additionalDutyCodes = [...new Set([...(row.additionalDutyCodes || []), ...expectedCodes])].sort();
      if (expectedCodes.some((code) => !previousCodes.has(code))) {
        diagnostics.appliedRows += 1;
      }
      if (expectedCodes.some((code) => !(row.additionalDutyCodes || []).includes(code))) {
        diagnostics.anomalies.push({
          hts: row.htsno,
          issue: "missing-applied-code",
          expected: expectedCodes
        });
      }
    }
    row.additionalDutyCodes = applyKnownStaticChina301Overrides(row, row.additionalDutyCodes || []);
  }
}

function getChinaTariffs301CodesForRow(htsno, chinaTariffs301Map) {
  const digits = normalizeStaticHtsDigits(htsno);
  if (!digits || digits.startsWith("99") || !chinaTariffs301Map?.size) {
    return [];
  }
  const codes = [];
  for (let length = Math.min(10, digits.length); length >= 4; length -= 1) {
    const prefixCodes = chinaTariffs301Map.get(digits.slice(0, length));
    if (prefixCodes?.length) {
      codes.push(...prefixCodes);
    }
  }
  return [...new Set(codes)].sort();
}

const staticKnownAdditionalDutyCodeOverrides = new Map([
  ["8421390115", new Set(["9903.88.01", "9903.88.69"])],
  ["3923210095", new Set(["9903.88.03", "9903.88.69"])],
  ["8424909080", new Set(["9903.88.03", "9903.88.69"])],
  ["8516290090", new Set(["9903.88.03", "9903.88.69"])],
  ["6307909825", new Set(["9903.88.15"])],
  ["6307909835", new Set(["9903.88.15"])],
  ["6307909842", new Set(["9903.91.07"])],
  ["6307909844", new Set(["9903.91.07"])],
  ["6307909850", new Set(["9903.91.07"])],
  ["6307909870", new Set(["9903.91.07"])],
  ["6307909875", new Set(["9903.91.07"])],
  ["6307909882", new Set(["9903.88.15"])],
  ["6307909884", new Set(["9903.88.15"])],
  ["6307909885", new Set(["9903.88.15"])],
  ["6307909887", new Set(["9903.88.15"])],
  ["6307909891", new Set(["9903.88.15", "9903.88.69"])]
]);

function applyKnownStaticChina301Overrides(row, codes) {
  const hts = normalizeStaticHtsDigits(row?.htsno);
  const allowedCodes = staticKnownAdditionalDutyCodeOverrides.get(hts);
  const values = new Set((Array.isArray(codes) ? codes : [codes]).filter(Boolean).map(String));
  applyStaticChina301Note20gAdjustments(hts, values);
  const normalizedValues = [...values].sort();
  if (!allowedCodes) {
    return normalizedValues;
  }
  const nonChinaCodes = normalizedValues.filter((code) => !isStaticChina301DutyCode(code));
  return [...new Set([...nonChinaCodes, ...allowedCodes])].sort();
}

function applyStaticChina301Note20gAdjustments(hts, values) {
  const digits = normalizeStaticHtsDigits(hts);
  if (!digits) {
    return;
  }
  for (const rule of china301Note20gSeatingOverrides) {
    if (!digits.startsWith(rule.prefix)) {
      continue;
    }
    if ((rule.exclude || []).some((excluded) => digits.startsWith(excluded))) {
      values.delete(rule.code);
    } else {
      values.add(rule.code);
    }
  }
}

function validateChinaTariffs301SearchCoverage(searchRows, snapshot, diagnostics) {
  const byDigits = new Map((searchRows || []).map((row) => [normalizeStaticHtsDigits(row.htsno), row]));
  for (const sentinel of snapshot?.sentinels || []) {
    const sourceCodes = normalizeChina301Codes(snapshot.byHts?.[sentinel.hts]);
    const expectedCode = normalizeChina301Code(sentinel.chapter99);
    const exampleDigits = normalizeStaticHtsDigits(sentinel.exampleHts || sentinel.hts);
    const row = byDigits.get(exampleDigits);
    if (sentinel.expected === "exclude") {
      if (row && (row.additionalDutyCodes || []).includes(expectedCode)) {
        diagnostics.anomalies.push({
          hts: formatStaticHts(exampleDigits),
          issue: "search-index-unexpected-code",
          unexpected: [expectedCode],
          sourceHts: sentinel.displayHts || sentinel.hts
        });
      }
      continue;
    }
    if (!expectedCode || !sourceCodes.includes(expectedCode)) {
      diagnostics.anomalies.push({
        hts: sentinel.displayHts || sentinel.hts,
        issue: "source-sentinel-missing",
        expected: [expectedCode || sentinel.chapter99].filter(Boolean)
      });
      continue;
    }
    if (!row || !(row.additionalDutyCodes || []).includes(expectedCode)) {
      diagnostics.anomalies.push({
        hts: formatStaticHts(exampleDigits),
        issue: "search-index-missing",
        expected: [expectedCode],
        sourceHts: sentinel.displayHts || sentinel.hts
      });
    }
  }
}

function finalizeChinaTariffs301SourceState(manifest, snapshot, diagnostics) {
  const count = snapshot.count || snapshot.entries?.length || 0;
  const anomalySamples = (diagnostics.anomalies || [])
    .slice(0, 5)
    .map((item) => `${item.hts}: ${item.issue}${item.expected?.length ? ` (${item.expected.join(",")})` : ""}`);
  const hasWarning = Boolean(
    snapshot.warning
    || snapshot.retainedPreviousRows
    || count < 10000
    || anomalySamples.length
  );

  setSourceState(manifest, "chinaTariffs301", {
    count,
    mappedPrefixes: snapshot.mappedPrefixes || Object.keys(snapshot.byHts || {}).length,
    expectedRows: diagnostics.expectedRows,
    appliedRows: diagnostics.appliedRows,
    anomalyCount: diagnostics.anomalies.length,
    anomalySamples,
    sourceWarning: snapshot.warning || "",
    retainedPreviousRows: Boolean(snapshot.retainedPreviousRows),
    fetchedAt: snapshot.generatedAt || now,
    status: hasWarning ? "warning" : "ok",
    message: hasWarning
      ? `China Tariffs 301 映射需复核${anomalySamples.length ? `：${anomalySamples.join("；")}` : snapshot.warning ? `：${snapshot.warning}` : ""}`
      : "China Tariffs 301 映射已同步并通过查询命中校验"
  });
}

async function exportSection232(manifest) {
  console.log("Exporting Section 232 index...");
  const vehiclePartsFile = path.join(dataDir, "section232-vehicle-parts.json");
  const oldVehicleParts = await readJsonSafe(vehiclePartsFile, null);
  let vehicleParts;

  try {
    const pythonCommand = process.env.PYTHON || "python";
    const parserPath = path.join(__dirname, "parse-section232-vehicle-parts.py");
    const result = await execFileAsync(pythonCommand, [parserPath], {
      cwd: rootDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8"
      },
      maxBuffer: 16 * 1024 * 1024,
      timeout: 4 * 60 * 1000
    });
    vehicleParts = JSON.parse(result.stdout);
  } catch (error) {
    if (!oldVehicleParts?.lists?.length) {
      throw error;
    }
    console.warn(`Section 232 vehicle-parts export failed, keeping previous snapshot: ${error.message}`);
    vehicleParts = {
      ...oldVehicleParts,
      retainedPreviousRows: true,
      warning: error.message
    };
  }

  const automobile = vehicleParts.lists?.find((list) => list.id === "automobile");
  const mhdv = vehicleParts.lists?.find((list) => list.id === "mhdv");
  if (!automobile?.codes?.some((entry) => entry.hts === "85122020") || !mhdv?.codes?.some((entry) => entry.hts === "85122020")) {
    throw new Error("Section 232 vehicle-parts export failed sentinel: 8512.20.20 must be in both official lists.");
  }
  await writeJson(vehiclePartsFile, vehicleParts);

  const old = await readJsonSafe(path.join(dataDir, "section232.json"), null);
  const data = await fetchJson("/api/static/section-232-index?refresh=1").catch((error) => {
    if (old) {
      console.warn(`Section 232 export failed, keeping previous snapshot: ${error.message}`);
      return { ...old, retainedPreviousRows: true };
    }
    throw error;
  });
  data.entries = mergeStaticSection232Entries([
    ...(data.entries || []),
    ...section232WoodProductEntries
  ]);
  data.woodProductsSourceUrl = data.woodProductsSourceUrl || section232WoodProductsSourceUrl;
  await writeJson(path.join(dataDir, "section232.json"), data);
  const vehiclePartsRows = (vehicleParts.lists || []).reduce((sum, list) => sum + (list.codes?.length || 0), 0);
  manifest.counts = {
    ...(manifest.counts || {}),
    section232Rows: (data.entries?.length || 0) + vehiclePartsRows,
    section232VehiclePartRows: vehiclePartsRows
  };
  setSourceState(manifest, "section232", {
    count: (data.entries?.length || 0) + vehiclePartsRows,
    url: data.sourceUrl || data.source?.url,
    effectiveNote: `${data.effectiveNote || "CBP Metals HTS List"}；车辆零部件清单 ${vehiclePartsRows} 条；木制品232补充 ${section232WoodProductEntries.length} 条。`,
    retainedPreviousRows: Boolean(vehicleParts.retainedPreviousRows || data.retainedPreviousRows),
    vehiclePartsFetchedAt: vehicleParts.generatedAt,
    fetchedAt: data.fetchedAt
  });
}

function mergeStaticSection232Entries(entries = []) {
  const merged = new Map();
  for (const entry of entries) {
    const chapter99 = String(entry.chapter99 || "").trim();
    const hts = normalizeStaticHtsDigits(entry.hts || entry.displayHts);
    if (!chapter99 || !hts) {
      continue;
    }
    merged.set(`${chapter99}|${hts}`, {
      ...entry,
      chapter99,
      hts,
      displayHts: entry.displayHts || formatStaticHts(hts)
    });
  }
  return [...merged.values()]
    .sort((a, b) => b.hts.length - a.hts.length || a.chapter99.localeCompare(b.chapter99));
}

async function exportPolicyRules(manifest) {
  console.log("Exporting policy duty monitor rules...");
  const old = await readJsonSafe(path.join(dataDir, "policy-rules.json"), null);
  const data = await buildPolicyRulesSnapshot({ now: new Date(now), previous: old }).catch((error) => {
    if (old?.rules?.length) {
      console.warn(`Policy rule monitor failed, keeping previous snapshot: ${error.message}`);
      return {
        ...old,
        status: "warning",
        retainedPreviousRules: true,
        alerts: [
          ...(old.alerts || []),
          {
            severity: "warning",
            title: "政策税项监控抓取失败",
            message: error.message,
            sourceUrl: sourceLabels.policyRules[3]
          }
        ]
      };
    }
    throw error;
  });
  if (!data.sources?.some(s => s.status === "ok" && s.detail?.chinaCode === "9903.05.31"))
    throw Error("CBP guidance unavailable or missing China rule");
  await writeJson(path.join(dataDir, "policy-rules.json"), data);
  manifest.counts = { ...(manifest.counts || {}), policyRuleRows: data.rules?.length || 0 };
  setSourceState(manifest, "policyRules", {
    status: data.status === "ok" ? "ok" : "warning",
    message: data.alerts?.length ? `发现 ${data.alerts.length} 条政策监控提示` : "Policy monitor updated",
    count: data.rules?.length || 0,
    retainedPreviousRules: Boolean(data.retainedPreviousRules),
    alertCount: data.alerts?.length || 0,
    candidateCount: data.candidates?.length || 0,
    sourceCount: data.sources?.length || 0,
    fetchedAt: data.generatedAt || now
  });
}

async function exportForcedLabor301(manifest) {
  console.log("Exporting forced labor Section 301 supplemental rule...");
  const policyRules = await readJsonSafe(path.join(dataDir, "policy-rules.json"), null)
    || await buildPolicyRulesSnapshot({ now: new Date(now) });
  const data = buildLegacyForcedLabor301Snapshot(policyRules, { generatedAt: now });
  await writeJson(path.join(dataDir, "forced-labor-301.json"), data);
  manifest.counts = { ...(manifest.counts || {}), forcedLabor301Rows: data.chapter99Rows?.length || 0 };
  setSourceState(manifest, "forcedLabor301", {
    count: data.chapter99Rows?.length || 0,
    sourceUrl: data.sourceUrl,
    effectiveFrom: data.effectiveFrom,
    retainedPreviousRules: Boolean(policyRules.retainedPreviousRules),
    country: data.country,
    fetchedAt: data.generatedAt
  });
}

async function exportForcedLaborExemptions(manifest) {
  console.log("Exporting CBP forced-labor Section 301 exclusions...");
  const filePath = path.join(dataDir, "forced-labor-exemptions.json");
  const old = await readJsonSafe(filePath, null);
  let data;

  try {
    const pythonCommand = process.env.PYTHON || "python";
    const parserPath = path.join(__dirname, "parse-forced-labor-exemptions.py");
    const result = await execFileAsync(pythonCommand, [parserPath], {
      cwd: rootDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8"
      },
      maxBuffer: 32 * 1024 * 1024,
      timeout: 4 * 60 * 1000
    });
    data = JSON.parse(result.stdout);
  } catch (error) {
    if (!old?.rules?.["9903.05.86"]?.codes?.length) {
      throw error;
    }
    console.warn(`Forced-labor exclusion export failed, keeping previous snapshot: ${error.message}`);
    data = {
      ...old,
      retainedPreviousRows: true,
      warning: error.message
    };
  }

  if (!data.rules?.["9903.05.86"]?.codes?.includes("8524.91.10")) {
    throw new Error("Forced-labor exclusion export failed sentinel: 8524.91.10 is missing from 9903.05.86.");
  }
  if (data.rules?.["9903.05.85"]?.effectiveTo !== "2026-07-28T04:01:00.000Z") {
    throw new Error("Forced-labor exclusion export failed sentinel: 9903.05.85 expiry is incorrect.");
  }

  await writeJson(filePath, data);
  const stats = data.statistics || {};
  manifest.counts = {
    ...(manifest.counts || {}),
    forcedLaborExemptionCodes: stats.exactExclusionCodes || 0,
    forcedLaborExemptionActiveRules: stats.activeRules || 0,
    forcedLaborExemptionExpiredRules: stats.expiredRules || 0
  };
  setSourceState(manifest, "forcedLaborExemptions", {
    count: stats.exactExclusionCodes || 0,
    activeRules: stats.activeRules || 0,
    expiredRules: stats.expiredRules || 0,
    expiredRule: "9903.05.85 截止 2026-07-28",
    particularArticles: stats.particularArticles || 0,
    conditionalHtsCodes: stats.conditionalHtsCodes || 0,
    retainedPreviousRows: Boolean(data.retainedPreviousRows),
    pdfUrl: data.pdfUrl,
    fetchedAt: data.generatedAt || now
  });
}

async function exportSection122(manifest) {
  console.log("Exporting Section 122 Annex II exclusion status...");
  const data = await readJsonSafe(path.join(dataDir, "section122-exclusions.json"), {
    generatedAt: now,
    sourceUrl: sourceLabels.section122[3],
    codes: []
  });
  const count = data.count || data.codes?.length || 0;
  manifest.counts = { ...(manifest.counts || {}), section122Rows: count };
  setSourceState(manifest, "section122", {
    status: "warning", message: "历史清单，参见官方来源核对记录",
    count,
    fetchedAt: data.generatedAt || now,
    sourceUrl: data.sourceUrl || sourceLabels.section122[3]
  });
}

async function exportCotton(manifest) {
  console.log("Exporting cotton assessment index...");
  const old = await readJsonSafe(path.join(dataDir, "cotton.json"), null);
  const data = await fetchJson("/api/static/cotton-index?refresh=1").catch((error) => {
    if (old) {
      console.warn(`Cotton export failed, keeping previous snapshot: ${error.message}`);
      return { ...old, retainedPreviousRows: true };
    }
    throw error;
  });
  if (!data.rows || data.rows.length === 0) {
    if (old?.rows?.length) {
      console.warn("Cotton export returned an empty table, keeping previous non-empty snapshot.");
      data.rows = old.rows;
      data.fetchedAt = old.fetchedAt;
      data.source = old.source || data.source;
      data.retainedPreviousRows = true;
    } else {
      throw new Error("Cotton export returned an empty table and no previous non-empty snapshot is available.");
    }
  }
  await writeJson(path.join(dataDir, "cotton.json"), data);
  manifest.counts = { ...(manifest.counts || {}), cottonRows: data.rows?.length || 0 };
  setSourceState(manifest, "cotton", { sourceUrl: data.source?.url, retainedPreviousRows: Boolean(data.retainedPreviousRows), count: data.rows?.length || 0, fetchedAt: data.fetchedAt || now });
}

async function exportAdCvd(manifest) {
  console.log("Exporting AD/CVD snapshot...");
  const old = await readJsonSafe(path.join(dataDir, "adcvd.json"), null);
  let data = await fetchJson("/api/static/adcvd-index?refresh=1").catch((error) => {
    if (old) {
      console.warn(`AD/CVD export failed, keeping previous snapshot: ${error.message}`);
      return { ...old, retainedPreviousEntries: true, official: { error: "站点检查未完成" } };
    }
    throw error;
  });

  if ((!data.entries || data.entries.length === 0) && old?.entries?.length) {
    data = {
      ...data,
      entries: old.entries,
      updatedAt: old.updatedAt,
      retainedPreviousEntries: true
    };
  }

  data = sanitizeAdCvdSnapshot(data);

  await writeJson(path.join(dataDir, "adcvd.json"), data);
  manifest.counts = { ...(manifest.counts || {}), adcvdRows: data.entries?.length || 0 };
  setSourceState(manifest, "adcvdOfficial", {
    status: data.official?.error || !data.official ? "error" : "ok",
    message: data.official?.error || !data.official ? "ACCESS 站点连接失败" : "ACCESS 站点可访问",
    count: data.official && !data.official.error ? 1 : 0,
    title: data.official?.title,
    fetchedAt: data.official?.fetchedAt || ""
  });
  setSourceState(manifest, "adcvdLocal", {
    retainedPreviousEntries: Boolean(data.retainedPreviousEntries),
    count: data.entries?.length || 0,
    updatedAt: data.updatedAt,
    fetchedAt: data.fetchedAt || now
  });
}

async function exportFdaFlags(manifest) {
  console.log("Exporting FDA FD1-FD4 HTS flag lists...");
  const filePath = path.join(dataDir, "fda-flags.json");
  const old = await readJsonSafe(filePath, null);
  let data;

  try {
    const pythonCommand = process.env.PYTHON || "python";
    const parserPath = path.join(__dirname, "parse-fda-flags.py");
    const result = await execFileAsync(pythonCommand, [parserPath], {
      cwd: rootDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8"
      },
      maxBuffer: 16 * 1024 * 1024,
      timeout: 4 * 60 * 1000
    });
    data = JSON.parse(result.stdout);
  } catch (error) {
    if (!old?.codes || Object.keys(old.codes).length === 0) {
      throw error;
    }
    console.warn(`FDA FD flag export failed, keeping previous snapshot: ${error.message}`);
    data = {
      ...old,
      retainedPreviousRows: true,
      warning: error.message
    };
  }

  if (!data.codes?.["8443310000"]?.some((record) => record.flag === "FD1")) {
    throw new Error("FDA FD flag export failed sentinel: 8443.31.0000 is not present in FD1.");
  }

  await writeJson(filePath, data);
  manifest.counts = {
    ...(manifest.counts || {}),
    fdaFlagRows: data.count || 0,
    fdaFlagCodes: data.uniqueCodeCount || Object.keys(data.codes || {}).length
  };
  setSourceState(manifest, "fdaFlags", {
    count: data.count || 0,
    uniqueCodeCount: data.uniqueCodeCount || Object.keys(data.codes || {}).length,
    datasetDates: Object.fromEntries(
      Object.entries(data.flags || {}).map(([flag, item]) => [flag, item.datasetDate || ""])
    ),
    retainedPreviousRows: Boolean(data.retainedPreviousRows),
    providerName: data.source?.providerName,
    fetchedAt: data.generatedAt || now
  });
}

async function exportEpaFlags(manifest) {
  console.log("Exporting EPA ACE EP3/EP5 HTS flag lists...");
  const filePath = path.join(dataDir, "epa-flags.json");
  const old = await readJsonSafe(filePath, null);
  let data;

  try {
    const pythonCommand = process.env.PYTHON || "python";
    const parserPath = path.join(__dirname, "parse-epa-flags.py");
    const result = await execFileAsync(pythonCommand, [parserPath], {
      cwd: rootDir,
      encoding: "utf8",
      env: {
        ...process.env,
        PYTHONIOENCODING: "utf-8"
      },
      maxBuffer: 8 * 1024 * 1024,
      timeout: 4 * 60 * 1000
    });
    data = JSON.parse(result.stdout);
  } catch (error) {
    if (!old?.codes || Object.keys(old.codes).length === 0) {
      throw error;
    }
    console.warn(`EPA EP3/EP5 flag export failed, keeping previous snapshot: ${error.message}`);
    data = {
      ...old,
      retainedPreviousRows: true,
      warning: error.message
    };
  }

  if (!data.codes?.["8509805095"]?.some((record) => record.flag === "EP5")) {
    throw new Error("EPA EP5 flag export failed sentinel: 8509.80.5095 is not present in EP5.");
  }
  if (!data.codes?.["8428330000"]?.some((record) => record.flag === "EP3")) {
    throw new Error("EPA EP3 flag export failed sentinel: 8428.33.0000 is not present in EP3.");
  }

  await writeJson(filePath, data);
  manifest.counts = {
    ...(manifest.counts || {}),
    epaFlagRows: data.count || 0,
    epaFlagCodes: data.uniqueCodeCount || Object.keys(data.codes || {}).length
  };
  setSourceState(manifest, "epaFlags", {
    count: data.count || 0,
    uniqueCodeCount: data.uniqueCodeCount || Object.keys(data.codes || {}).length,
    datasetDates: Object.fromEntries(
      Object.entries(data.flags || {}).map(([flag, item]) => [flag, item.datasetDate || ""])
    ),
    retainedPreviousRows: Boolean(data.retainedPreviousRows),
    providerName: data.source?.providerName,
    fetchedAt: data.generatedAt || now
  });
}

function sanitizeAdCvdSnapshot(data) {
  const source = { ...(data.source || {}) };
  delete source.csvPath;
  delete source.workbookPath;
  return {
    ...data,
    source: {
      ...source,
      name: source.name || "China AD/CVD HTS dataset",
      officialUrl: source.officialUrl || "https://access.trade.gov/adcvd"
    }
  };
}

async function exportTranslations(manifest) {
  console.log("Building verified description translation cache...");
  const old = JSON.parse(await readFile(path.join(dataDir, "translations.json"), "utf8"));
  const corrections = JSON.parse(await readFile(path.join(__dirname, "reviewed-descriptions.json"), "utf8"));
  for (const [en, zh] of Object.entries(corrections)) {
    const digits = text => (text.match(/\d+(?:\.\d+)*/g) || []).sort().join("|");
    if (!en.trim() || typeof zh !== "string" || !isUsableChineseDescription(zh, en) || digits(en) !== digits(zh)) {
      throw new Error(`Invalid reviewed translation for ${en}`);
    }
  }
  if (!old.values || !manifest.chapters?.length) throw new Error("Missing translations or HTS manifest.");
  const rows = [];
  for (const [chapter] of manifest.chapters || []) {
    const data = JSON.parse(await readFile(path.join(chaptersDir, `${chapter}.json`), "utf8"));
    rows.push(...data.value);
  }
  if (rows.length !== manifest.counts.htsRows) throw new Error("Incomplete HTS snapshot.");
  const values = {};
  const methods = {};

  for (const [description, translation] of Object.entries(old.values || {})) {
    if (description && isUsableChineseDescription(translation, description)) {
      values[description] = String(translation).trim();
      methods[description] = old.methods?.[description] || "local-glossary";
    }
  }

  const descriptions = new Set();
  for (const row of rows) {
    const description = String(row.description || "").trim();
    if (!description) {
      continue;
    }
    descriptions.add(description);
    const exact = getExactDescriptionZh(row) || corrections[description];
    const deterministic = getDeterministicDescriptionZh(row);
    const draft = !values[description] || methods[description] === "local-glossary"
      ? lookupGlossary(description) : "";
    const translation = exact || draft || values[description] || deterministic || getPreferredDescriptionZh(row) || "";
    if (isUsableChineseDescription(translation, description)) {
      values[description] = translation;
      methods[description] = exact
        ? "curated"
        : (methods[description] || (deterministic && translation === deterministic ? "deterministic:chemical-structured" : "local-glossary"));
    }
  }
  for (const description of Object.keys(values)) {
    if (!descriptions.has(description)) {
      delete values[description];
      delete methods[description];
    }
  }
  const calibratedDescriptions = Object.values(methods)
    .filter((method) => method === "curated"
      || method === "github-models"
      || String(method || "").startsWith("deterministic:")
      || String(method || "").startsWith("copilot-cli:")).length;
  const attempts = Object.fromEntries(
    Object.entries(old.attempts || {})
      .filter(([key, count]) => descriptions.has(key) && Number(count) > 0 && (!values[key] || methods[key] === "local-glossary"))
  );

  const coveredRows = rows.filter(row => values[String(row.description || "").trim()]).length;
  const baseCoverage = {
    totalRows: rows.length,
    coveredRows,
    totalDescriptions: descriptions.size,
    cachedDescriptions: Object.keys(values).length,
    pendingDescriptions: Math.max(0, descriptions.size - Object.keys(values).length),
    calibratedDescriptions,
    pendingCalibration: Math.max(0, descriptions.size - calibratedDescriptions)
  };
  const existingState = (manifest.sources || []).find((source) => source.id === "translations")?.state;
  const existingTranslationDetail = existingState?.detail || {};
  const progressDetail = preserveTranslationProgress({
    ...(old.coverage || {}),
    ...existingTranslationDetail
  }, baseCoverage);
  const data = {
    generatedAt: now,
    sourceGeneratedAt: manifest.htsFetchedAt || old.sourceGeneratedAt || "",
    coverage: {
      ...baseCoverage,
      ...progressDetail
    },
    values,
    methods,
    failureReasons: Object.fromEntries(Object.entries(old.failureReasons || {}).filter(([key]) => attempts[key])),
    attempts
  };
  await writeJson(path.join(dataDir, "translations.json"), data);
  manifest.counts = { ...(manifest.counts || {}), translations: Object.keys(data.values).length };
  setSourceState(manifest, "translations", {
    status: progressDetail.failedThisRun ? "warning" : "ok",
    message: progressDetail.failedThisRun ? "上次翻译仍有未通过或延期的词条" : "中文词库已更新",
    ...data.coverage,
    count: data.coverage.cachedDescriptions,
    fetchedAt: now
  });
}

function expandScope(value) {
  if (!value || value === "all") {
    return ["hts", "policyRules", "forcedLabor301", "forcedLaborExemptions", "section122", "section232", "cotton", "adcvd", "epaFlags", "fdaFlags", "translations"];
  }
  return [...new Set(String(value).split(",").map((item) => item.trim()).filter(Boolean))];
}

function mergeSources(existing, selected, counts) {
  const byId = new Map((existing || []).map((source) => [source.id, source]));
  for (const selectedScope of selected) {
    const config = syncSourceConfig[selectedScope];
    if (!config) {
      continue;
    }
    for (const id of config.ids) {
      const labels = sourceLabels[id] || [id, id, ""];
      const current = byId.get(id) || {};
      const refreshConfiguredLabel = id === "section232" || id === "translations";
      const existingState = current.state || {};
      const existingDetail = existingState.detail || {};
      const preserveNonOkStatus = existingState.status && existingState.status !== "ok";
      byId.set(id, {
        id,
        name: refreshConfiguredLabel ? labels[0] : current.name || labels[0],
        sourceName: refreshConfiguredLabel ? labels[1] : current.sourceName || labels[1],
        url: current.url || labels[3] || "",
        description: refreshConfiguredLabel ? labels[2] : current.description || labels[2],
        intervalMinutes: config.minutes,
        state: {
          ...existingState,
          id,
          status: preserveNonOkStatus ? existingState.status : "ok",
          message: preserveNonOkStatus ? existingState.message || "Static snapshot needs review" : "Static snapshot updated",
          lastCheckedAt: now,
          lastSyncAt: existingState.lastSyncAt || existingDetail.fetchedAt || "",
          nextSyncAt: new Date(Date.now() + (existingState.status === "error" ? feedMinutes.htsStatus : config.minutes) * 60 * 1000).toISOString(),
          detail: {
            ...existingDetail,
            count: existingDetail.count ?? countForSource(id, counts)
          }
        }
      });
    }
  }
  return [...byId.values()].sort((a, b) => sourceOrder(a.id) - sourceOrder(b.id));
}

function setSourceState(manifest, id, detail) {
  manifest.sources = manifest.sources || [];
  let source = manifest.sources.find((item) => item.id === id);
  if (!source) {
    const labels = sourceLabels[id] || [id, id, "", ""];
    source = {
      id,
      name: labels[0],
      sourceName: labels[1],
      url: labels[3] || "",
      description: labels[2] || "",
      intervalMinutes: intervalMinutesForSource(id),
      state: {}
    };
    manifest.sources.push(source);
  }
  const retained = detail.retainedPreviousRows || detail.retainedPreviousEntries || detail.retainedPreviousRules;
  source.state = {
    ...(source.state || {}),
    status: detail.status || (retained ? "warning" : "ok"),
    message: detail.message || (retained ? "本次沿用上次可用数据" : "Static snapshot updated"),
    lastSyncAt: detail.status === "error" || retained
      ? source.state?.lastSyncAt || "" : detail.fetchedAt || now,
    detail: {
      ...((source.state || {}).detail || {}),
      ...omitStateFields(detail)
    }
  };
}

function omitStateFields(detail) {
  const { status, message, ...rest } = detail || {};
  return rest;
}

function intervalMinutesForSource(id) {
  for (const config of Object.values(syncSourceConfig)) {
    if (config.ids.includes(id)) {
      return config.minutes;
    }
  }
  return 0;
}

function countForSource(id, counts) {
  if (id === "chapter99") return counts.chapter99Rows || 0;
  if (id === "chinaTariffs301") return counts.chinaTariffs301Rows || 0;
  if (id === "policyRules") return counts.policyRuleRows || 0;
  if (id === "forcedLabor301") return counts.forcedLabor301Rows || 0;
  if (id === "forcedLaborExemptions") return counts.forcedLaborExemptionCodes || 0;
  if (id === "section122") return counts.section122Rows || 0;
  if (id === "section232") return counts.section232Rows || 0;
  if (id === "cotton") return counts.cottonRows || 0;
  if (id === "adcvdLocal") return counts.adcvdRows || 0;
  if (id === "epaFlags") return counts.epaFlagRows || 0;
  if (id === "fdaFlags") return counts.fdaFlagRows || 0;
  if (id === "translations") return counts.translations || 0;
  return 1;
}

function sourceOrder(id) {
  return ["htsStatus", "chapter99", "chinaTariffs301", "policyRules", "forcedLabor301", "forcedLaborExemptions", "section122", "section232", "cotton", "adcvdOfficial", "adcvdLocal", "epaFlags", "fdaFlags", "translations"].indexOf(id);
}

function preserveTranslationProgress(previousCoverage, currentCoverage) {
  const preservedKeys = [
    "lastTranslationAt",
    "cachedBeforeRun",
    "calibratedBeforeRun",
    "acceptedThisRun",
    "rejectedThisRun",
    "deferredThisRun",
    "failedThisRun",
    "newTranslationsThisRun",
    "newCalibrationsThisRun",
    "deterministicAcceptedThisRun",
    "deterministicNewThisRun",
    "selectedForThisRun",
    "translatedThisRun",
    "reviewedThisRun",
    "qualityRetriesThisRun",
    "translationRunsPerDay"
  ];
  const detail = {};
  for (const key of preservedKeys) {
    if (previousCoverage?.[key] != null) {
      detail[key] = previousCoverage[key];
    }
  }
  detail.translationRunsPerDay = Number(detail.translationRunsPerDay || 4);
  detail.failedThisRun = Number(detail.failedThisRun ?? (Number(detail.rejectedThisRun || 0) + Number(detail.deferredThisRun || 0)));
  if (detail.newTranslationsThisRun == null && detail.acceptedThisRun != null) {
    detail.newTranslationsThisRun = Number(detail.acceptedThisRun || 0);
  }
  const progress = Number(detail.newCalibrationsThisRun || detail.acceptedThisRun || 0);
  return {
    ...detail,
    ...estimateTranslationCompletion(currentCoverage.pendingCalibration, progress, detail.translationRunsPerDay)
  };
}

function estimateTranslationCompletion(pendingCalibration, progressThisRun, runsPerDay) {
  const remaining = Number(pendingCalibration || 0);
  const progress = Number(progressThisRun || 0);
  const dailyRuns = Math.max(1, Number(runsPerDay || 1));
  if (remaining <= 0) {
    return {
      estimatedCompletionRuns: 0,
      estimatedCompletionDays: 0,
      estimatedCompletionAt: now
    };
  }
  if (progress <= 0) {
    return {
      estimatedCompletionRuns: null,
      estimatedCompletionDays: null,
      estimatedCompletionAt: ""
    };
  }
  const runs = Math.ceil(remaining / progress);
  const days = runs / dailyRuns;
  return {
    estimatedCompletionRuns: runs,
    estimatedCompletionDays: Math.round(days * 10) / 10,
    estimatedCompletionAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
  };
}

async function startServer() {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      NODE_ENV: "production"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  child.stdout.on("data", (chunk) => process.stdout.write(`[server] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[server] ${chunk}`));
  child.on("exit", (code) => {
    if (code && process.exitCode == null) {
      process.exitCode = code;
    }
  });
  return child;
}

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 60000) {
    try {
      await fetchJson("/api/chapters");
      return;
    } catch {
      await delay(1000);
    }
  }
  throw new Error(`Server did not become ready at ${baseUrl}`);
}

async function fetchJson(route) {
  const response = await fetch(`${baseUrl}${route}`, {
    signal: AbortSignal.timeout(route.startsWith("/api/status") ? 30000 : 90000),
    headers: { accept: "application/json" }
  });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid JSON from ${route}: ${text.slice(0, 120)}`);
  }
  if (!response.ok) {
    throw new Error(`${route} HTTP ${response.status}: ${data.detail || data.error || "unknown"}`);
  }
  return data;
}

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(data)}\n`, "utf8");
}

function normalizeStaticHtsDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function normalizeChina301Code(value) {
  const text = String(value || "").trim();
  const dotted = text.match(/\b9903\.(?:88|91|92)\.\d{2}\b/);
  if (dotted) {
    return dotted[0];
  }
  const digits = normalizeStaticHtsDigits(text);
  if (/^9903(?:88|91|92)\d{2}$/.test(digits)) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
  }
  return "";
}

function normalizeChina301Codes(values) {
  const list = Array.isArray(values) ? values : [values];
  return [...new Set(list.map(normalizeChina301Code).filter(Boolean))].sort();
}

function isStaticChina301DutyCode(code) {
  return Boolean(normalizeChina301Code(code));
}

function formatStaticHts(value) {
  const digits = normalizeStaticHtsDigits(value);
  if (digits.length >= 10) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}.${digits.slice(8, 10)}`;
  }
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
  }
  if (digits.length >= 6) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}`;
  }
  return digits;
}

function getReleaseLabel(release) {
  return release?.description || release?.title || release?.name || "USITC HTS";
}

function getArgValue(name) {
  const index = process.argv.lastIndexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
