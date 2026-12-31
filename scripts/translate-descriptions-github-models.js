import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  buildClassificationCandidates,
  getDeterministicDescriptionZh,
  isUsableChineseDescription
} from "../public/description-helper.js";

import { loadFixedTranslations } from "./description-glossary.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "public", "data");
const chaptersDir = path.join(dataDir, "chapters");
const translationsPath = path.join(dataDir, "translations.json");
const manifestPath = path.join(dataDir, "manifest.json");
const dryRun = process.argv.includes("--dry-run");
const selfTest = process.argv.includes("--self-test");
const token = process.env.COPILOT_GITHUB_TOKEN || process.env.GITHUB_TOKEN || "";
const provider = "github-copilot-cli";
const copilotDefaultModel = "copilot-default";
const translationModel = process.env.COPILOT_TRANSLATION_MODEL || process.env.COPILOT_MODEL || copilotDefaultModel;
const reviewModel = process.env.COPILOT_REVIEW_MODEL || translationModel;
const copilotCommand = process.env.COPILOT_CLI_PATH || "copilot";
const batchLimit = positiveInteger(process.env.TRANSLATION_BATCH_LIMIT, 2000);
const batchSize = Math.min(40, positiveInteger(process.env.TRANSLATION_BATCH_SIZE, 40));
const qualityCycles = Math.min(3, positiveInteger(process.env.TRANSLATION_QUALITY_CYCLES, 2));
const requestRetries = Math.min(4, positiveInteger(process.env.COPILOT_REQUEST_RETRIES, 3));
const maxAiCredits = Math.max(30, positiveInteger(process.env.COPILOT_MAX_AI_CREDITS, 30));
const translationRunsPerDay = positiveInteger(process.env.TRANSLATION_RUNS_PER_DAY, 2);
const singleItemFallbackLimit = Math.min(5, positiveInteger(process.env.COPILOT_SINGLE_ITEM_FALLBACK_LIMIT, 0));
const requestTimeoutMs = Math.max(30000, positiveInteger(process.env.COPILOT_REQUEST_TIMEOUT_MS, 240000));
const now = new Date().toISOString();
const execFileAsync = promisify(execFile);
let copilotRequestSequence = 0;

if (selfTest) {
  runSelfTest();
  process.exit(0);
}

const manifest = await readJson(manifestPath);
const cache = await readJson(translationsPath);
if (!cache.values || !manifest.chapters?.length) throw new Error("Missing translations or HTS manifest.");
const rows = [];

for (const [chapter] of manifest.chapters || []) {
  const data = await readJson(path.join(chaptersDir, `${chapter}.json`));
  rows.push(...buildClassificationCandidates(data.value).map(({ row }) => row));
}
if (rows.length !== manifest.counts.htsRows) throw new Error("Incomplete HTS snapshot.");

const descriptions = new Map();
for (const row of rows) {
  const description = String(row.description || "").trim();
  if (!description) continue;
  if (descriptions.has(description)) {
    descriptions.get(description).rowCount += 1;
    continue;
  }
  descriptions.set(description, {
    rowCount: 1,
    description,
    htsno: String(row.htsno || ""),
    descriptionEn: String(row.descriptionEn || row.description || ""),
    descriptionZh: String(row.descriptionZh || ""),
    parent: String(row.classificationPath?.at(-1)?.description || "")
  });
}

const values = Object.fromEntries(
  Object.entries(cache.values || {})
    .filter(([description, translation]) =>
      descriptions.has(description) && isUsableChineseDescription(translation, description)
    )
);
const methods = Object.fromEntries(
  Object.keys(values).map((description) => [
    description,
    cache.methods?.[description] || "local-glossary"
  ])
);
const attempts = Object.fromEntries(
  Object.entries(cache.attempts || {})
    .filter(([description, count]) => descriptions.has(description) && Number(count) > 0)
);
const cachedBeforeRun = Object.keys(values).length;
const failureReasons = { ...cache.failureReasons };
const calibratedBeforeRun = Object.values(methods).filter(isCalibratedMethod).length;

let deterministicAccepted = 0;
let deterministicNew = 0;
const fixed = await loadFixedTranslations();
for (const item of descriptions.values()) {
  const exact = fixed(item.description);
  if (isCalibratedMethod(methods[item.description]) && (!exact || values[item.description]===exact)) {
    continue;
  }
  const deterministic = exact || getDeterministicDescriptionZh(item);
  if (deterministic && isUsableChineseDescription(deterministic, item.description)) {
    if (!isUsableChineseDescription(values[item.description], item.description)) {
      deterministicNew += 1;
    }
    values[item.description] = deterministic;
    methods[item.description] = exact ? "curated" : "deterministic:chemical-structured";
    delete attempts[item.description];
    deterministicAccepted += 1;
  }
}

const queue = [...descriptions.values()]
  .filter(({ description }) => !isCalibratedMethod(methods[description]))
  .sort((left, right) =>
    Number(attempts[left.description] || 0) - Number(attempts[right.description] || 0)
      || right.rowCount - left.rowCount
      || scoreDescriptionDifficulty(left.description) - scoreDescriptionDifficulty(right.description)
      || left.description.localeCompare(right.description)
  );
const missing = queue.filter(item => !values[item.description]);
const drafts = queue.filter(item => values[item.description]);
const draftCount = Math.min(drafts.length, Math.max(Math.floor(batchLimit / 5), batchLimit - missing.length));
const pending = [
  ...missing.slice(0, batchLimit - draftCount),
  ...drafts.slice(0, draftCount)
];
const calibratedBefore = Object.values(methods).filter(isCalibratedMethod).length;

console.log(JSON.stringify({
  translationModel,
  reviewModel,
  maxAiCredits,
  requestTimeoutMs,
  qualityCycles,
  deterministicAccepted,
  totalDescriptions: descriptions.size,
  publishedDescriptions: Object.keys(values).length,
  calibratedDescriptions: calibratedBefore,
  pendingCalibration: descriptions.size - calibratedBefore,
  selectedForThisRun: pending.length,
  dryRun
}));

if (dryRun) {
  process.exit(0);
}
if (pending.length && !token) {
  throw new Error("COPILOT_GITHUB_TOKEN or GITHUB_TOKEN is required for Copilot CLI translation.");
}

let accepted = deterministicAccepted;
let rejected = 0;
let deferred = 0;
let translated = 0;
let reviewed = 0;
let qualityRetries = 0;
for (let offset = 0; offset < pending.length; offset += batchSize) {
  const batch = pending.slice(offset, offset + batchSize);
  console.log(`Starting batch ${offset / batchSize + 1} with ${batch.length} descriptions.`);
  let result;
  try {
    result = await translateAndReviewBatch(batch);
  } catch (error) {
    if (isProviderUnavailableError(error)) {
      deferred = pending.length - offset;
      console.warn(`Translation provider unavailable; ${deferred} items deferred: ${error.message}`);
      break;
    }
    rejected += batch.length;
    for (const item of batch) {
      attempts[item.description] = Number(attempts[item.description] || 0) + 1;
      failureReasons[item.description] = "批次处理异常";
    }
    console.warn(`Batch ${offset / batchSize + 1} deferred: ${error.message}`);
    await delay(4000);
    continue;
  }
  translated += result.translated;
  reviewed += result.reviewed;
  qualityRetries += result.qualityRetries;
  for (const item of batch) {
    const finalTranslation = result.accepted.get(item.description) || "";
    if (finalTranslation) {
      values[item.description] = finalTranslation;
      methods[item.description] = `copilot-cli:${translationModel}+review:${reviewModel}`;
      delete attempts[item.description];
      accepted += 1;
    } else {
      attempts[item.description] = Number(attempts[item.description] || 0) + 1;
      failureReasons[item.description] = result.failures.get(item.description) || "模型未返回译文";
      rejected += 1;
    }
  }
  console.log(
    `Processed ${Math.min(offset + batch.length, pending.length)}/${pending.length}; `
      + `accepted=${accepted}; rejected=${rejected}; reviewed=${reviewed}; qualityRetries=${qualityRetries}`
  );
  await delay(750);
}

const coveredRows = rows.filter((row) => values[String(row.description || "").trim()]).length;
const sortedValues = Object.fromEntries(
  Object.entries(values).sort(([left], [right]) => left.localeCompare(right))
);
const sortedMethods = Object.fromEntries(
  Object.keys(sortedValues).map((description) => [
    description,
    methods[description] || "local-glossary"
  ])
);
const sortedAttempts = Object.fromEntries(
  Object.entries(attempts)
    .filter(([description, count]) => descriptions.has(description) && Number(count) > 0)
    .sort(([left], [right]) => left.localeCompare(right))
);
const calibratedDescriptions = Object.values(sortedMethods).filter(isCalibratedMethod).length;
const updatedCache = {
  ...cache,
  generatedAt: now,
  reviewMethod: "See per-entry methods. Local glossary entries are pending review.",
  coverage: buildCoverageSnapshot({
    totalRows: rows.length,
    coveredRows,
    totalDescriptions: descriptions.size,
    cachedDescriptions: Object.keys(sortedValues).length,
    calibratedDescriptions,
    cachedBeforeRun,
    calibratedBeforeRun,
    accepted,
    rejected,
    deferred,
    translated,
    reviewed,
    qualityRetries,
    deterministicAccepted,
    deterministicNew,
    selectedForThisRun: pending.length
  }),
  values: sortedValues,
  methods: sortedMethods,
  attempts: sortedAttempts,
  failureReasons: Object.fromEntries(Object.entries(failureReasons).filter(([key]) => sortedAttempts[key]))
};
await writeJson(translationsPath, updatedCache);

manifest.counts = {
  ...(manifest.counts || {}),
  translations: Object.keys(sortedValues).length
};
const translationSource = (manifest.sources || []).find((source) => source.id === "translations");
if (translationSource) {
  translationSource.name = "商品中文描述缓存";
  translationSource.state = {
    ...(translationSource.state || {}),
    status: rejected || deferred ? "warning" : "ok",
    message: deferred
      ? `${accepted} 条通过，${rejected} 条质量校验未通过，${deferred} 条因模型服务不可用延期`
      : rejected
        ? `${accepted} 条通过，${rejected} 条质量校验未通过并转入下次重译`
        : `${accepted} 条自动校准完成`,
    lastSyncAt: now,
    lastCheckedAt: now,
    nextSyncAt: new Date(Date.parse(now) + (translationSource.intervalMinutes || 720) * 60000).toISOString(),
    detail: {
      ...updatedCache.coverage,
      count: Object.keys(sortedValues).length,
      provider,
      translationModel,
      reviewModel,
      maxAiCredits,
      qualityCycles,
      fetchedAt: now
    }
  };
}
await writeJson(manifestPath, manifest);

async function translateAndReviewBatch(items) {
  const accepted = new Map();
  const failuresByKey = new Map();
  let remaining = [...items];
  let translated = 0;
  let reviewed = 0;
  let qualityRetries = 0;

  for (let cycle = 1; cycle <= qualityCycles && remaining.length; cycle += 1) {
    for (const item of remaining) failuresByKey.set(item.description, "模型未返回译文");
    console.log(`Quality cycle ${cycle}/${qualityCycles}: translating ${remaining.length} descriptions.`);
    let translations;
    try {
      translations = await translateBatch(remaining, cycle);
    } catch (error) {
      if (isProviderUnavailableError(error)) {
        throw error;
      }
      console.warn(`Translation batch JSON fallback on cycle ${cycle}: ${error.message}`);
      translations = singleItemFallbackLimit
        ? await translateBatchIndividually(remaining.slice(0, singleItemFallbackLimit), cycle)
        : new Map();
    }
    translated += translations.size;
    console.log(`Quality cycle ${cycle}/${qualityCycles}: received ${translations.size} translations.`);

    const candidates = remaining
      .map((item) => ({
        item,
        zh: normalizeTariffTranslation(item.description, translations.get(item.description) || "")
      }))
      .filter(({ zh }) => zh);

    if (!candidates.length) {
      qualityRetries += remaining.length;
      continue;
    }

    let reviews;
    try {
      console.log(`Quality cycle ${cycle}/${qualityCycles}: reviewing ${candidates.length} translations.`);
      reviews = await reviewBatch(candidates, cycle);
    } catch (error) {
      if (isProviderUnavailableError(error)) {
        throw error;
      }
      console.warn(`No valid independent review on cycle ${cycle}: ${error.message}`);
      reviews = new Map();
    }
    reviewed += reviews.size;
    console.log(`Quality cycle ${cycle}/${qualityCycles}: reviewed ${reviews.size} translations.`);

    const retry = [];
    const reasons = new Map();
    for (const candidate of candidates) {
      const review = reviews.get(candidate.item.description);
      const reviewedTranslation = normalizeTariffTranslation(
        candidate.item.description,
        review?.zh || candidate.zh
      );
      const failures = automaticCheckFailures(candidate.item.description, reviewedTranslation);

      if (review?.approved === true && !failures.length) {
        accepted.set(candidate.item.description, reviewedTranslation);
      } else {
        const reason = !review ? "missing-review" : !review.approved ? "review-rejected" : failures[0].split(":")[0];
        const reasonText = {
          "missing-review": "缺少有效复核结果",
          "review-rejected": "复核未通过",
          "unusable-chinese": "中文不完整或包含未识别的外文",
          "numeric-mismatch": "数字不一致",
          "legal-boundary": "范围或限定词不一致"
        };
        failuresByKey.set(candidate.item.description, reasonText[reason] || reason);
        reasons.set(reason, (reasons.get(reason) || 0) + 1);
        retry.push(candidate.item);
      }
    }

    const missingReview = remaining.filter((item) =>
      !accepted.has(item.description) && !retry.some((candidate) => candidate.description === item.description)
    );
    retry.push(...missingReview);
    if (retry.length) {
      console.log("Retry reasons:", { ...Object.fromEntries(reasons), missingTranslation: missingReview.length });
    }
    qualityRetries += retry.length;
    remaining = retry;

    if (remaining.length && cycle < qualityCycles) {
      await delay(cycle * 2000);
    }
  }

  return {
    accepted,
    failures: failuresByKey,
    translated,
    reviewed,
    qualityRetries
  };
}

async function translateBatch(items, cycle) {
  const numbered = items.map((item, index) => ({
    id: String(index),
    hts: item.htsno,
    parent: item.parent,
    en: item.description
  }));
  const parsed = await requestStructuredModel([
    "Act as a senior Chinese customs tariff translator.",
    "Translate official U.S. Harmonized Tariff Schedule classification fragments into precise Simplified Chinese, not marketing copy.",
    "Use each item's HTS number and parent description only to resolve classification context; translate only its en field.",
    `This is quality cycle ${cycle} of ${qualityCycles}. Return a fresh careful translation for every item.`,
    "Preserve every number, decimal, currency amount, percentage, HTS reference, material, use, exclusion, comparison boundary and trailing colon.",
    "Required terminology: electric motor=电动机; generator=发电机; generating set=发电机组; AC=交流; DC=直流; output=输出功率; W=瓦; kW=千瓦; parts=零件; accessories=附件; other=其他; whether or not=不论是否; excluding=不包括; provided for in=归入; not elsewhere specified or included=未列名或未包括.",
    "Do not explain, infer, omit, merge, summarize or add legal meaning. Do not leave English prose in zh. Preserve parenthesized Latin scientific names verbatim after the Chinese common name.",
    "Translate measurement units to Chinese, e.g. mm=毫米, kg=千克, kVA=千伏安. Keep digits as written. Use 小于 for less than, 不低于 for not less than, 不超过 for not exceeding.",
    "Use compact valid JSON. Escape any newline inside a JSON string as \\n.",
    "Return JSON only as {\"translations\":[{\"id\":\"0\",\"zh\":\"...\"}]} with exactly one result for every input id.",
    `INPUT_JSON=${JSON.stringify({ items: numbered })}`
  ].join("\n"), translationModel, (value) =>
    validateEntryArray(value, "translations")
  , `translate cycle ${cycle} (${items.length} items)`);
  const result = new Map();
  const expected = new Set(numbered.map((item) => item.id));
  let ignored = 0;
  for (const entry of parsed.translations || []) {
    const id = normalizeModelId(entry?.id);
    const index = Number(id);
    const zh = String(entry?.zh || entry?.translation || entry?.chinese || entry?.zhCn || "").trim();
    if (Number.isInteger(index) && expected.has(id) && items[index] && zh) {
      result.set(items[index].description, zh);
    } else {
      ignored += 1;
    }
  }
  if (ignored) {
    console.warn(`Ignored ${ignored} malformed translation entr${ignored === 1 ? "y" : "ies"} in cycle ${cycle}.`);
  }
  return result;
}

async function translateBatchIndividually(items, cycle) {
  const result = new Map();
  for (const item of items) {
    try {
      const single = await translateBatch([item], cycle);
      const translation = single.get(item.description);
      if (translation) {
        result.set(item.description, translation);
      }
    } catch (error) {
      if (isProviderUnavailableError(error)) {
        throw error;
      }
      console.warn(`Single translation skipped for ${item.htsno || "unknown HTS"}: ${error.message}`);
    }
  }
  return result;
}

async function reviewBatch(candidates, cycle) {
  const numbered = candidates.map((candidate, index) => ({
    id: String(index),
    hts: candidate.item.htsno,
    parent: candidate.item.parent,
    en: candidate.item.description,
    candidateZh: candidate.zh
  }));
  const parsed = await requestStructuredModel([
    "Act as an independent senior HTS bilingual reviewer.",
    "Review each Chinese candidate against the English HTS classification fragment and parent context.",
    "Approve only if the final Chinese is exact, complete, legally faithful and fluent Simplified Chinese.",
    "If the candidate omits or adds meaning, mistranslates material/use/range/negation, leaves English prose, or loses numbers, return approved=false and provide a corrected zh.",
    "Keep every number, decimal, currency amount, percentage, HTS reference, material, use, exclusion, comparison boundary and trailing colon. Latin scientific names in parentheses must be preserved.",
    "For approved entries, omit zh entirely to keep the response short. Never split a JSON token across lines.",
    "Use compact valid JSON. Escape any newline inside a JSON string as \\n.",
    "Return JSON only as {\"reviews\":[{\"id\":\"0\",\"approved\":true},{\"id\":\"1\",\"approved\":false,\"zh\":\"corrected translation\"}]} with exactly one result for every input id.",
    `This is quality cycle ${cycle} of ${qualityCycles}.`,
    `INPUT_JSON=${JSON.stringify({ items: numbered })}`
  ].join("\n"), reviewModel, (value) => {
    return validateEntryArray(value, "reviews");
  }, `review cycle ${cycle} (${candidates.length} items)`);

  const result = new Map();
  const expected = new Set(numbered.map((item) => item.id));
  let ignored = 0;
  for (const entry of parsed.reviews || []) {
    const id = normalizeModelId(entry?.id);
    const index = Number(id);
    const zh = entry?.approved === true ? candidates[index]?.zh : String(entry?.zh || "").trim();
    if (Number.isInteger(index) && expected.has(id) && candidates[index] && zh) {
      const issues = Array.isArray(entry.issues) ? entry.issues : [];
      result.set(candidates[index].item.description, {
        approved: entry.approved === true,
        zh,
        issues
      });
    } else {
      ignored += 1;
    }
  }
  if (ignored) {
    console.warn(`Ignored ${ignored} malformed review entr${ignored === 1 ? "y" : "ies"} in cycle ${cycle}.`);
  }
  return result;
}


async function requestStructuredModel(prompt, modelName, validate, label = "structured request") {
  let lastError;
  for (let attempt = 1; attempt <= requestRetries; attempt += 1) {
    const startedAt = Date.now();
    const requestId = ++copilotRequestSequence;
    console.log(`Copilot request #${requestId} start: ${label}; attempt ${attempt}/${requestRetries}; model=${modelName || copilotDefaultModel}; timeoutMs=${requestTimeoutMs}`);
    try {
      const response = await invokeCopilot(prompt, modelName);
      const parsed = parseModelJson(response);
      validate(parsed);
      console.log(`Copilot request #${requestId} ok: ${label}; elapsedMs=${Date.now() - startedAt}`);
      return parsed;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`Copilot request #${requestId} failed: ${label}; attempt ${attempt}/${requestRetries}; elapsedMs=${Date.now() - startedAt}; ${lastError.message}`);
      if (isProviderUnavailableError(lastError)) {
        throw lastError;
      }
    }
    if (attempt < requestRetries) await delay(attempt * 4000);
  }
  throw lastError;
}

async function invokeCopilot(prompt, modelName) {
  try {
    const { stdout } = await execFileAsync(copilotCommand, [
      "--prompt", prompt,
      "--silent",
      "--stream=off",
      "--no-color",
      "--no-ask-user",
      "--no-custom-instructions",
      "--no-auto-update",
      "--no-remote",
      "--no-remote-export",
      `--max-ai-credits=${maxAiCredits}`,
      ...modelCliArgs(modelName)
    ], {
      env: {
        ...process.env,
        COPILOT_GITHUB_TOKEN: token
      },
      maxBuffer: 16 * 1024 * 1024,
      timeout: requestTimeoutMs,
      windowsHide: true
    });
    if (!String(stdout || "").trim()) {
      throw new Error("Copilot CLI returned an empty response.");
    }
    return String(stdout);
  } catch (error) {
    const detail = [
      error?.stderr,
      error?.stdout,
      `exit=${error?.code || "unknown"}`,
      error?.signal ? `signal=${error.signal}` : "",
      error?.killed ? "killed=true" : ""
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(`Copilot CLI request failed: ${stripAnsi(detail || "unknown error").slice(0, 1000)}`);
  }
}

function parseModelJson(value) {
  const text = stripAnsi(String(value || "")).trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    return parseJsonPayload(fenced[1].trim());
  }
  if (text.startsWith("{")) {
    return parseJsonPayload(text);
  }
  const object = extractFirstJsonObject(text);
  if (!object) {
    throw new Error("Model response did not contain a JSON object.");
  }
  return parseJsonPayload(object);
}

function extractFirstJsonObject(text) {
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === "\"") {
        inString = false;
      }
      continue;
    }

    if (char === "\"") {
      inString = true;
    } else if (char === "{") {
      if (depth === 0) {
        start = index;
      }
      depth += 1;
    } else if (char === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        return text.slice(start, index + 1);
      }
    }
  }
  return "";
}

function validateExactEntries(parsed, key, expectedIds, requiredStringFields = []) {
  const entries = parsed?.[key];
  if (!Array.isArray(entries)) {
    throw new Error(`Model response is missing ${key} array.`);
  }

  const expected = new Set(expectedIds.map(String));
  const seen = new Set();
  for (const entry of entries) {
    const id = String(entry?.id ?? "");
    if (!expected.has(id)) {
      throw new Error(`Model response returned unexpected id ${id}.`);
    }
    if (seen.has(id)) {
      throw new Error(`Model response returned duplicate id ${id}.`);
    }
    seen.add(id);
    for (const field of requiredStringFields) {
      if (typeof entry[field] !== "string" || !entry[field].trim()) {
        throw new Error(`Model response entry ${id} is missing string field ${field}.`);
      }
    }
  }

  if (seen.size !== expected.size) {
    const missing = [...expected].filter((id) => !seen.has(id));
    throw new Error(`Model response is missing ids: ${missing.join(",")}.`);
  }
  return entries;
}

function validateEntryArray(parsed, key) {
  const entries = parsed?.[key];
  if (!Array.isArray(entries)) {
    throw new Error(`Model response is missing ${key} array.`);
  }
  return entries;
}

function normalizeModelId(value) {
  return String(value ?? "")
    .trim()
    .replace(/^["'#\s]+|["'\s]+$/g, "");
}

function stripAnsi(value) {
  return String(value || "").replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, "");
}

function modelCliArgs(modelName) {
  return modelName && modelName !== copilotDefaultModel ? [`--model=${modelName}`] : [];
}

function parseJsonPayload(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    const repaired = escapeControlCharactersInsideJsonStrings(value)
      // CLI output can wrap a JSON boolean at the terminal width. Skip all strings.
      .replace(/"(?:[^"\\]|\\.)*"|:\s*(?:t\s*r\s*u\s*e|f\s*a\s*l\s*s\s*e)(?=\s*[,}])/g,
        token => token.startsWith(":") ? token.replace(/\s/g, "") : token);
    if (repaired !== value) {
      return JSON.parse(repaired);
    }
    throw error;
  }
}

function escapeControlCharactersInsideJsonStrings(value) {
  let output = "";
  let inString = false;
  let escaped = false;

  for (const char of String(value || "")) {
    if (!inString) {
      output += char;
      if (char === "\"") {
        inString = true;
      }
      continue;
    }

    if (escaped) {
      output += char;
      escaped = false;
    } else if (char === "\\") {
      output += char;
      escaped = true;
    } else if (char === "\"") {
      output += char;
      inString = false;
    } else if (char === "\n") {
      output += "\\n";
    } else if (char === "\r") {
      output += "\\r";
    } else if (char === "\t") {
      output += "\\t";
    } else {
      output += char;
    }
  }
  return output;
}

function normalizeTariffTranslation(english, translation) {
  let value = String(translation || "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/克瓦/g, "千瓦")
    .replace(/发电机组（不包括发电机组）/g, "发电机（不包括发电机组）")
    .replace(/无刷子/g, "无刷式")
    .replace(/\bAC\b/gi, "交流")
    .replace(/\bDC\b/gi, "直流")
    .replace(/\bkW\b/gi, "千瓦")
    .replace(/\bW\b/g, "瓦")
    .trim();

  if (/:\s*$/.test(english) && !/[：:]\s*$/.test(value)) {
    value += "：";
  }
  return value.replace(/:$/, "：");
}

function automaticCheckFailures(english, translation) {
  const failures = [];
  if (!isUsableChineseDescription(translation, english)) {
    failures.push("unusable-chinese");
  }
  const sourceNumbers = extractNumericTokens(english);
  const targetNumbers = extractNumericTokens(translation);
  if (sourceNumbers.join("|") !== targetNumbers.join("|")) {
    failures.push(`numeric-mismatch:${sourceNumbers.join("|")}!=${targetNumbers.join("|")}`);
  }
  const legalBoundaries = [
    ["exclusion", /\b(?:except|excluding|other than)\b/i, /(?:除|不包括|以外)/],
    ["not-exceeding", /\bnot exceeding\b/i, /(?:不超过|不高于)/],
    ["not-over", /\bnot over\b/i, /(?:不超过|不多于)/],
    ["less-than", /(?<!not )\bless than\b(?! or equal)/i, /(?<!不)(?:少于|低于|不足|小于)/],
    ["not-less-than", /\bnot less than\b/i, /(?:不少于|不低于|不小于|至少|以上)/],
    ["at-least", /\b(?:at least|or more)\b/i, /(?:至少|以上|不少于|不低于|不小于)/],
    ["whether-or-not", /\bwhether or not\b/i, /(?:不论是否|无论是否|不管是否)/],
    ["without", /\bwithout\b/i, /(?:不含|无|没有)/],
    ["parts", /(?<!in )\bparts?\b/i, /(?:零件|部件|配件)/],
    ["accessories", /\baccessories\b/i, /(?:附件|配件)/]
  ];
  for (const [name, sourcePattern, targetPattern] of legalBoundaries) {
    if (sourcePattern.test(english) && !targetPattern.test(translation)) {
      failures.push(`legal-boundary:${name}`);
    }
  }
  return failures;
}

function passesAutomaticChecks(english, translation) {
  return automaticCheckFailures(english, translation).length === 0;
}

function extractNumericTokens(value) {
  return (String(value || "").match(/\d[\d,]*(?:\.\d+)?/g) || [])
    .map((number) => number.replace(/,/g, ""))
    .sort();
}

function isProviderUnavailableError(error) {
  return /(?:401|403|404|410|authentication|authorization|not licensed|not available|billing|budget|quota|copilot requests|model is not supported|command not found|ENOENT)/i
    .test(String(error?.message || error || ""));
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function buildCoverageSnapshot(stats) {
  const cachedDescriptions = Number(stats.cachedDescriptions || 0);
  const calibratedDescriptions = Number(stats.calibratedDescriptions || 0);
  const totalDescriptions = Number(stats.totalDescriptions || 0);
  const pendingCalibration = Math.max(0, totalDescriptions - calibratedDescriptions);
  const newTranslationsThisRun = Math.max(0, cachedDescriptions - Number(stats.cachedBeforeRun || 0));
  const newCalibrationsThisRun = Math.max(0, calibratedDescriptions - Number(stats.calibratedBeforeRun || 0));
  const failedThisRun = Number(stats.rejected || 0) + Number(stats.deferred || 0);
  const estimate = estimateTranslationCompletion(
    pendingCalibration,
    newCalibrationsThisRun || Number(stats.accepted || 0),
    translationRunsPerDay
  );

  return {
    lastTranslationAt: now,
    totalRows: Number(stats.totalRows || 0),
    coveredRows: Number(stats.coveredRows || 0),
    totalDescriptions,
    cachedDescriptions,
    pendingDescriptions: Math.max(0, totalDescriptions - cachedDescriptions),
    calibratedDescriptions,
    pendingCalibration,
    cachedBeforeRun: Number(stats.cachedBeforeRun || 0),
    calibratedBeforeRun: Number(stats.calibratedBeforeRun || 0),
    acceptedThisRun: Number(stats.accepted || 0),
    rejectedThisRun: Number(stats.rejected || 0),
    deferredThisRun: Number(stats.deferred || 0),
    failedThisRun,
    newTranslationsThisRun,
    newCalibrationsThisRun,
    deterministicAcceptedThisRun: Number(stats.deterministicAccepted || 0),
    deterministicNewThisRun: Number(stats.deterministicNew || 0),
    selectedForThisRun: Number(stats.selectedForThisRun || 0),
    translatedThisRun: Number(stats.translated || 0),
    reviewedThisRun: Number(stats.reviewed || 0),
    qualityRetriesThisRun: Number(stats.qualityRetries || 0),
    translationRunsPerDay,
    ...estimate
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

function isCalibratedMethod(method) {
  return method === "curated"
    || method === "github-models"
    || String(method || "").startsWith("deterministic:")
    || String(method || "").startsWith("copilot-cli:");
}

function scoreDescriptionDifficulty(description) {
  const text = String(description || "");
  let score = Math.min(200, Math.floor(text.length / 20));
  if (/\bCAS\s+Nos?\./i.test(text)) {
    score += 200;
  }
  if (/\(provided (?:for )?in subn?heading [\d.]+\)/i.test(text)) {
    score += 120;
  }
  if (/[A-Za-z]{2,}[-)]?\d|[-\u2010-\u2015][A-Za-z]{2,}|\b(?:acid|chloride|sulfate|oxide|phenyl|methyl|ethyl|propyl|amine|azole|ester)\b/i.test(text)) {
    score += 80;
  }
  if (/^[A-Z][A-Za-z ]{2,60}:?$/.test(text)) {
    score -= 30;
  }
  return score;
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function runSelfTest() {
  assert.equal(
    parseModelJson("note\n```json\n{\"translations\":[{\"id\":\"0\",\"zh\":\"马：\"}]}\n```").translations[0].zh,
    "马："
  );
  assert.equal(
    parseModelJson("prefix {\"reviews\":[{\"id\":\"0\",\"approved\":true,\"zh\":\"其他：\",\"issues\":[]}]} suffix").reviews[0].approved,
    true
  );
  assert.equal(
    parseModelJson("{\"translations\":[{\"id\":\"0\",\"zh\":\"第一行\n第二行\"}]}").translations[0].zh,
    "第一行\n第二行"
  );
  assert.throws(
    () => validateExactEntries({ translations: [{ id: "0", zh: "其他：" }] }, "translations", ["0", "1"], ["zh"]),
    /missing ids/
  );
  assert.equal(
    passesAutomaticChecks("Of an output exceeding 750 W but not exceeding 75 kW:", "输出功率超过750瓦但不超过75千瓦："),
    true
  );
  assert.equal(
    passesAutomaticChecks("Of an output exceeding 750 W but not exceeding 75 kW:", "输出功率超过750瓦："),
    false
  );
  assert.equal(
    normalizeTariffTranslation("Brushless", "无刷子"),
    "无刷式"
  );
  console.log("Translation pipeline self-test passed.");
}

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

async function writeJson(file, value) {
  await writeFile(file, JSON.stringify(value), "utf8");
}
