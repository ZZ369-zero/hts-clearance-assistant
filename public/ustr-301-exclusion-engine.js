const EXCLUSION_CODE = "9903.88.69";
const VALID_FROM = "2024-06-15";
export const ustrHeadings = Object.freeze({
  [EXCLUSION_CODE]: VALID_FROM,
  "9903.88.70": "2024-01-01"
});
export const VALID_TO = "2027-01-09";
// Only these officially verified scopes can affect estimates. Product-specific
// entries additionally require an explicit confirmation; an HTS match is not enough.
// 89 FR 46948 Annex C and USITC 2026 HTS Rev. 24, Chapter 99, U.S. note
// 20(vvv). Require the full product description, not just the reporting number.
// Each record pins the heading via the note subdivision and the two PDF pages.
const conditionalListings = [
  // digits, part, item, USTR page, USITC page, confirmation key, full condition
  ["8421390115","i",13,5,488,"airPurifierUnder36kg","电动空气净化设备，单台商品重量低于 36 公斤（不含 36 公斤）"],
  ["8436800090","i",18,5,489,"animalFeedingMachine","动物喂食机械"],
  ["8436990090","i",19,5,489,"animalFeedingMachinePart","动物喂食机械的零件"],
  ["8501104020","i",25,5,489,"permanentSplitCapacitorMotor","永久分相电容式交流电动机，功率不超过 16 W"],
  ["8501312000","i",27,6,489,"dcMotorOutputAndValue","直流电动机，输出功率大于 37.5 W 且不超过 74.6 W，每台价值超过 2 美元且不超过 30 美元"],
  ["8501514040","i",28,6,489,"rolledSteelMotor","采用轧制钢机架的多相交流电动机"],
  ["8536904000","i",31,6,489,"ringTerminal","环形接线端子，适用电压不超过 1,000 V"],
  ["8407909010","ii",8,7,490,"gasEngineDisplacement","天然气或液态丙烷（LP）发动机，单台排量大于 2 升且不超过 2.5 升"],
  ["8424899000","ii",9,7,490,"handSolutionDispenser","洗手液或手部消毒液分配器，采用手动泵或电池供电的接近感应泵，每台重量不超过 3 公斤"],
  ["8501106080","ii",10,7,490,"vehicleSeatMotor","为调节机动车座椅设计、带连接电缆的电动机，输出功率至少 18.65 W 且不超过 37.5 W"],
  ["8504409580","iii",53,11,494,"weatherPowerAdapter","气象传感器或气象站显示器的电源适配器"],
  ["8516290090","iii",55,11,494,"electricFireplaceUpTo55kg","电壁炉，单台重量不超过 55 公斤（含 55 公斤）"],
  ["3913100000","iv",9,13,495,"sodiumAlginateResin","海藻酸钠树脂，CAS 号为 9005-38-3"]
];

const VERIFIED_PRODUCT_EXCLUSIONS = new Map();
const baseByPart = {i:"01", ii:"02", iii:"03", iv:"15"};
const conditionKeys = new Set();
function register(digits, part, item, detail) {
  if (!/^\d{10}$/.test(digits) || VERIFIED_PRODUCT_EXCLUSIONS.has(digits) || !Object.hasOwn(baseByPart,part))
    throw Error("Invalid or duplicate 301 listing");
  VERIFIED_PRODUCT_EXCLUSIONS.set(digits,Object.freeze({
    baseCode:"9903.88." + baseByPart[part],
    displayHts:digits.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1.$2.$3.$4"),
    officialStatisticalNumber:digits.replace(/^(\d{4})(\d{2})(\d{4})$/, "$1.$2.$3"),
    noteReference:"U.S. note 20(vvv)(" + part + ")(" + item + ")",
    ...detail
  }));
}
for (const [digits,part,item,ustrPage,htsPage,conditionKey,condition] of conditionalListings) {
  if (!condition || !conditionKey || conditionKeys.has(conditionKey)) throw Error("Invalid 301 condition");
  conditionKeys.add(conditionKey);
  register(digits,part,item,{ustrPage,htsPage,conditionKey,condition,conditionLabel:"确认商品为"+condition});
}

export function conditionalExclusionFor(htsno) {
  const item = VERIFIED_PRODUCT_EXCLUSIONS.get(String(htsno || "").replace(/[.\s]/g,""));
  return item?.conditionKey ? item : null;
}

// USITC 2026 HTS Rev. 24, Ch. 99, 20(vvv), PDF pp. 488, 490–492 and 495.
// Only the items that enumerate statistical numbers without additional product
// descriptions. Explicit item numbers keep a split from shifting later citations.
const directListings = [
  ["i", [
    [1,"8483509040"], [2,"8607211000"], [3,"9030904600"]
  ]],
  ["ii", [
    [1,"9025198010"], [2,"9025198020"], [3,"9025198085"]
  ]],
  ["iii", [
    [1,"0304725000"], [2,"0304831015"], [3,"0304831020"],
    [4,"0304835015"], [5,"0304835020"], [6,"0304835090"],
    [7,"3808945010"], [8,"3923210095"], [9,"5603920070"], [9,"5603920095"],
    [10,"5603930090"], [11,"6505008015"], [12,"8424909080"], [13,"8425310100"]
  ]],
  ["iv", [
    [1,"0505100050"], [2,"0505100055"], [3,"3401190000"],
    [4,"3926909915","2026-07-01"], [4,"3926909920","2026-07-01"],
    [5,"5504100000"], [6,"6210105010"], [7,"6210105090"], [8,"6506106030"]
  ]]
];
for (const [part,listings] of directListings) {
  for (const [item,digits,from = VALID_FROM] of listings) register(digits,part,item,{from});
}

// The footnotes can omit the exclusion heading. Request it only for a
// separately enumerated exact number with its matching base duty. The
// calculation still requires both official headings and the verified period.
export function listedExclusionHeading(htsno, codes) {
  const key = String(htsno || "").replace(/[.\s]/g,"");
  const item = VERIFIED_PRODUCT_EXCLUSIONS.get(key);
  return item && !item.conditionKey && codes.has(item.baseCode) ? EXCLUSION_CODE : "";
}

const OFFICIAL_SOURCES = [
  {
    label: "USTR 2024 排除清单：U.S. note 20(vvv)",
    url: "https://ustr.gov/sites/default/files/89%20FRN%2046948%20%28May%2030%2C%202024%29.pdf"
  },
  {
    label: "USTR 延期通知 · 已核实至 " + VALID_TO,
    url: "https://www.govinfo.gov/content/pkg/FR-2026-11-10/html/2026-22925.htm"
  }
];
function sourcesFor(item) {
  const sources = OFFICIAL_SOURCES.map(source=>({...source}));
  if (item?.conditionKey) {
    sources[0].url += "#page="+item.ustrPage;
    sources.push({label:item.noteReference+" · HTS 2026 Rev. 24 第 "+item.htsPage+" 页",
      url:"https://hts.usitc.gov/reststop/file?release=2026HTSRev24&filename=Chapter%2099#page="+item.htsPage});
  }
  if (item?.from && item.from !== VALID_FROM) sources.push({
    label:"USITC 2026 年 7 月换号表 · 第 44 页",
    url:"https://www.usitc.gov/tariff_affairs/documents/list_of_committee_changes_for_july_1_2026_final.pdf#page=44"
  });
  return sources;
}

const ENTRY_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

// Entry dates are U.S. consumption-entry / withdrawal dates. Date-only inputs
// retain that legal date; timestamps use U.S. Eastern time, never host time.
export function normalizeUstrEntryDate(value) {
  if (typeof value === "string") {
    const text = value.trim();
    const dateOnly = text.match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
    if (dateOnly) {
      const date = `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`;
      return isValidCalendarDate(date) ? date : "";
    }
    // Reject local-time and loosely parsed dates: they depend on the browser's
    // location or can silently roll an invalid calendar date into the next month.
    const timestamp = text.match(/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i);
    if (!timestamp || !isValidCalendarDate(timestamp[1])) {
      return "";
    }
    value = new Date(text);
  }
  if (!(value instanceof Date) && typeof value !== "number") {
    return "";
  }
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "";
  }
  const parts = Object.fromEntries(ENTRY_DATE_FORMAT.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function isValidCalendarDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const months = "january february march april may june july august september october november december".split(" ");
function parseHeadingDate(raw) {
  const [name, day, year] = raw.toLowerCase().replace(",","").split(" ");
  const month = months.indexOf(name) + 1;
  const iso = [year,String(month).padStart(2,"0"),day.padStart(2,"0")].join("-");
  return month && isValidCalendarDate(iso) ? iso : null;
}

// Match the full English range in the actual Chapter 99 heading. A date in
// another note, an impossible date or conflicting source text is not evidence.
export function chapter99Period(row) {
  const start = Object.hasOwn(ustrHeadings, row?.htsno) && ustrHeadings[row.htsno];
  if (!start || row.duplicateHeading) return null;
  const texts = [...new Set([row.descriptionEn,row.description].filter(Boolean))];
  const dates = texts.map(text => {
    const clean = String(text).replace(/\s+/g," ");
    const ranges = [...clean.matchAll(/\bon or after ([a-z]+ \d{1,2}, \d{4}),? and through ([a-z]+ \d{1,2}, \d{4})\b/gi)];
    if (ranges.length !== 1) return null;
    const values = ranges[0].slice(1).map(parseHeadingDate);
    return values.every(Boolean) && values[0] <= values[1] ? values : null;
  });
  const first = dates[0];
  if (!first || dates.some(d=>!d || d[0]!==first[0] || d[1]!==first[1])) return null;
  return {from:first[0], through:first[1], agrees:first[0]===start && first[1]===VALID_TO};
}

// Do not let the last of two duplicate headings silently win a Map lookup.
export function ustrPeriods(rows) {
  return Object.fromEntries(Object.keys(ustrHeadings).map(code => {
    const matches = Array.isArray(rows) ? rows.filter(r => r?.htsno === code) : [];
    return [code, matches.length === 1 ? chapter99Period(matches[0]) : null];
  }));
}

export function periodAgrees(periods, code) {
  const period = periods?.[code];
  return Object.hasOwn(ustrHeadings, code) && period?.agrees === true &&
    period.from === ustrHeadings[code] && period.through === VALID_TO;
}

// Keep this adapter in the browser. New exports and the release checks must
// always contain both headings. Never promote a partial new record to legacy.
export function resolveUstrReview(review, chapter, expectedAt) {
  if (review == null) return null;
  const legacy = !Object.hasOwn(review, "chapter99Periods") &&
    !Object.hasOwn(review, "chapter99GeneratedAt") && review.chapter99PeriodAgrees === true &&
    review.chapter99From === VALID_FROM && review.chapter99Through === VALID_TO;
  const versionIssue = chapter !== undefined && (!expectedAt || chapter?.generatedAt !== expectedAt ||
    (!legacy && review.chapter99GeneratedAt !== expectedAt));
  const raw = chapter === undefined ? null : ustrPeriods(chapter?.value);
  const records = legacy ? raw : review.chapter99Periods;
  // The legacy dates describe only .69. A negative aggregate flag is
  // expected when just one heading is bad, so do not invalidate its sibling.
  const summaryConflict = review.chapter99PeriodAgrees !== true &&
    Object.keys(ustrHeadings).every(code=>periodAgrees(records,code));
  const sharedIssue = review.verified301Through !== VALID_TO ? "301 公告核实期限不符或缺失" :
    versionIssue ? "第 99 章版本不一致，请重新加载" :
    summaryConflict ? "301 期限汇总与条款记录不一致" : "";
  const periods = Object.fromEntries(Object.keys(ustrHeadings).map(code=>{
    const summaryOk = code !== EXCLUSION_CODE ||
      (review.chapter99From === VALID_FROM && review.chapter99Through === VALID_TO);
    const valid = !sharedIssue && summaryOk && periodAgrees(records,code) && (!raw || periodAgrees(raw,code));
    return [code, valid ? records[code] : null];
  }));
  return {...review, chapter99Periods:periods, sharedIssue, legacy301:legacy && Boolean(raw)};
}

// These are review priorities, not additional expiry dates or new legal rules.
function deadlineStage(days) {
  if (!Number.isFinite(days)) return ["unknown", ""];
  if (days < 0) return ["expired", "已过核实期限，未自动续期"];
  if (days === 0) return ["today", "今天截止（美东）"];
  const left = "距截止 " + days + " 天";
  if (days === 1) return ["tomorrow", left + "，明日截止（美东）"];
  if (days <= 3) return ["urgent", left + "，请复核入境日期"];
  if (days <= 7) return ["week", left + "，请查最新公告"];
  return days <= 30 ? ["upcoming", left] : ["normal", ""];
}

// Use the same Eastern calendar day for the page, the local trial and Actions.
// An upcoming deadline is a reminder, never evidence of an extension.
export function reviewUstrPeriod(review, now = Date.now(), heading = null) {
  const check = review?.checks?.ustr301;
  const age = Number(now) - Date.parse(check?.checkedAt);
  const day = normalizeUstrEntryDate(now);
  const days = (Date.parse(VALID_TO) - Date.parse(day)) / 86400000;
  // Legacy summary fields describe the whole snapshot. A product only needs
  // its own heading, plus the independently verified bulletin deadline.
  const agrees = review?.verified301Through === VALID_TO && (Object.hasOwn(ustrHeadings, heading) ||
    (review.chapter99PeriodAgrees === true && review.chapter99From === VALID_FROM && review.chapter99Through === VALID_TO));
  const codes = Object.hasOwn(ustrHeadings, heading) ? [heading] : Object.keys(ustrHeadings);
  const conflicts = codes.filter(code => !periodAgrees(review?.chapter99Periods, code));
  const issue = !review ? "301 官方核对记录暂不可用" :
    review.sharedIssue || (conflicts.length ? conflicts.join("、") + " 第 99 章期限不符或缺失" :
    !agrees || !Number.isFinite(days) ? "第 99 章与核实期限不符或日期缺失" :
    check?.failedAt || !Number.isFinite(age) || age < -60000 || age >= 14*3600000 ||
    !Array.isArray(check.notices) || !(check.count > 0) ? "USTR 公告核查失败或已超时" :
    check.notices.length ? "USTR 有新排除候选公告待核" : "");
  const [stage, reminder] = deadlineStage(days);
  return {day, days, through:VALID_TO, issue, reminder, stage};
}

export function applyChapter99ExclusionRules(rules, rowsByCode, subjectRow = null, context = {}) {
  const exclusionCodes = new Set(
    rules.map((rule) => rule.code).filter((code) => isUstr301ExclusionHeading(rowsByCode.get(code), code))
  );
  if (!exclusionCodes.size) {
    return rules;
  }

  const productDigits = String(subjectRow?.htsno || "").replace(/[.\s]/g, "");
  const product = VERIFIED_PRODUCT_EXCLUSIONS.get(productDigits);
  const validFrom = product?.from || VALID_FROM;
  const entryDate = normalizeUstrEntryDate(
    context.entryDate !== undefined ? context.entryDate
      : context.referenceDate !== undefined ? context.referenceDate : new Date()
  );
  const isChinaOrigin = /^(China|CN|中国)$/i.test(String(context.originCountry || "").trim());
  const nextRules = [];
  for (const rule of rules) {
    const code = rule.code || "";
    const row = rowsByCode.get(code);
    const listedExclusion = code === product?.baseCode ? product : null;
    if (exclusionCodes.has(code)) {
      continue;
    }
    // Prefer the known listed exclusion when several exclusion headings exist.
    const excludedBy = listedExclusion && exclusionCodes.has(EXCLUSION_CODE)
      && hasHeadingReference(row, EXCLUSION_CODE)
      ? EXCLUSION_CODE : [...exclusionCodes].find((candidate) => hasHeadingReference(row, candidate));
    if (!excludedBy) {
      nextRules.push(rule);
      continue;
    }

    const verifiedRelationship = listedExclusion && code === listedExclusion.baseCode
      && excludedBy === EXCLUSION_CODE
      && hasVerifiedListedExclusionRelationship(row, rowsByCode.get(EXCLUSION_CODE), listedExclusion.baseCode);
    const tracked = excludedBy === EXCLUSION_CODE || excludedBy === "9903.88.70";
    // A conflict for one heading must not revoke the other. A delayed notice
    // check alone does not change the published Chapter 99 dates.
    const disputedPeriod = tracked && (!chapter99Period(rowsByCode.get(excludedBy))?.agrees ||
      (context.periods !== undefined && !periodAgrees(context.periods, excludedBy)));
    const expired = tracked && entryDate > VALID_TO;
    if (expired || disputedPeriod) {
      const status = disputedPeriod ? "期限待核" : "排除已截止";
      const message = disputedPeriod
        ? (context.periodIssue || "第 99 章期限与已核实公告不一致或不完整") + "，暂停自动排除。"
        : "已过 " + VALID_TO + "（美东）的核实期限，未自动续期。";
      nextRules.push({
        ...rule, exclusionApplies:false, exemptionStatus:status, exemptionCode:excludedBy,
        possibleExemptions:(rule.possibleExemptions || []).filter(x=>x.code!==excludedBy),
        exemptionSources:sourcesFor(listedExclusion),
        ustrProductCondition:listedExclusion?.conditionKey && code === listedExclusion.baseCode
          ? {key:listedExclusion.conditionKey, label:listedExclusion.conditionLabel, confirmed:false, available:false, message}
          : null,
        ustrReview:message, summaryZh:excludedBy + " " + message + "保留基础加征项，请核对最新公告。",
        note:message
      });
      continue;
    }
    const activeDate = Boolean(entryDate && entryDate >= validFrom && entryDate <= VALID_TO);
    const rateText = code === "9903.88.15" ? "7.5%" : "25%";
    const conditionConfirmed = listedExclusion?.conditionKey
      ? context.productConditions?.[listedExclusion.conditionKey] === true : true;
    const ustrProductCondition = listedExclusion?.conditionKey && code === listedExclusion.baseCode
      ? {
          key: listedExclusion.conditionKey, rateText,
          label: listedExclusion.conditionLabel,
          confirmed: conditionConfirmed,
          available: Boolean(verifiedRelationship && isChinaOrigin && activeDate),
          message: !entryDate ? "入境日期无效，暂不能应用排除。"
            : entryDate < VALID_FROM ? `本条排除自 ${VALID_FROM} 生效。`
            : !isChinaOrigin ? "本条 301 产品排除适用于中国原产商品。"
            : !verifiedRelationship ? "官方条款读取不完整，暂不能应用排除，请刷新数据。"
            : "按美东日期估算。勾选后仅排除本项 "+rateText+"，其他税项仍分别计算。"
        } : null;
    const autoExempt = verifiedRelationship && isChinaOrigin && activeDate && conditionConfirmed;
    if (autoExempt) {
      nextRules.push({
        ...rule,
        autoApply: false,
        exclusionApplies: true,
        possibleExemptions: (rule.possibleExemptions || []).filter((item) => item.code !== EXCLUSION_CODE),
        exemptionCode: EXCLUSION_CODE,
        exemptionMatchedHts: listedExclusion.displayHts,
        exemptionStatus: "已排除",
        exemptionEntryDate: entryDate,
        exemptionValidFrom: validFrom,
        exemptionValidTo: VALID_TO,
        exemptionSourceUrl: OFFICIAL_SOURCES[0].url,
        exemptionSources: sourcesFor(listedExclusion),
        ustrProductCondition,
        summaryZh: `${listedExclusion.displayHts} 符合 ${listedExclusion.noteReference} 排除规则${listedExclusion.conditionKey ? "，已确认商品为"+listedExclusion.condition : ""}；按中国原产、美国消费入境/提取消费日期 ${entryDate}，适用 ${EXCLUSION_CODE}，${listedExclusion.baseCode} 的 ${rateText} 已排除，不计入估算。`,
        note: `${rule.note || "301 加征项"}；官方统计号 ${listedExclusion.officialStatisticalNumber}，按归类正确、中国原产${listedExclusion.conditionKey ? "、已确认的商品条件" : ""}及有效日期计算。本统计号适用期 ${validFrom} 至 ${VALID_TO}（含当日，按美国东部日期）；依据 USTR 89 FR 46948 及 2026 年延期通知。普通关税及其他适用税项仍分别计算。`
      });
      continue;
    }

    const beforeListing = Boolean(listedExclusion?.from && entryDate && entryDate < validFrom);
    const prompt = buildUstr301ExclusionPrompt({ baseCode: code, exclusionCode: excludedBy, exclusionRow: rowsByCode.get(excludedBy), productDigits });
    if (tracked) prompt.expiryLabel = VALID_TO;
    nextRules.push({
      ...rule,
      possibleExemptions: [...(rule.possibleExemptions || []).filter((item) => item.code !== excludedBy), prompt],
      exemptionCode: excludedBy,
      exemptionStatus: beforeListing ? "尚未生效" : "条件豁免",
      exemptionSourceUrl: prompt.sourceUrl,
      exemptionSources: listedExclusion ? sourcesFor(listedExclusion) : undefined,
      ustrProductCondition,
      summaryZh: beforeListing ? `该统计号自 ${validFrom} 起适用，未自动排除。` : ustrProductCondition
        ? `${listedExclusion.noteReference}，${listedExclusion.condition}，可按 ${EXCLUSION_CODE} 排除 ${listedExclusion.baseCode} 的 ${rateText}。有效至 ${VALID_TO}（美国东部日期）。${ustrProductCondition.available ? "商品条件未确认时仍计入该 "+rateText+"。" : ustrProductCondition.message}`
        : rule.summaryZh,
      note: `${rule.note || "301 加征项"}；${excludedBy} 为可能适用的 USTR 产品排除项，需按商品描述、原产国和美国消费入境/提取消费日期复核。`
    });
  }
  return nextRules;
}

function headingDescription(row) {
  return `${row?.description || ""} ${row?.descriptionEn || ""} ${row?.descriptionZh || ""}`;
}

function isUstr301ExclusionHeading(row, code) {
  if (!/^9903\.88\.\d{2}$/.test(String(code || ""))) {
    return false;
  }
  return /covered by an exclusion|exclusion granted by the U\.S\. Trade Representative|产品排除/i.test(headingDescription(row))
    && !/\+\s*\d+(?:\.\d+)?\s*%/.test(String(row?.general || ""));
}

function hasHeadingReference(row, code) {
  const escaped = code.replace(/\./g, "\\.");
  return new RegExp(`(?:^|[^0-9.])${escaped}(?![0-9.])`).test(headingDescription(row));
}

function hasVerifiedListedExclusionRelationship(baseRow, exclusionRow, baseCode) {
  const baseDescription = `${baseRow?.description || ""} ${baseRow?.descriptionEn || ""}`;
  const exclusionDescription = `${exclusionRow?.description || ""} ${exclusionRow?.descriptionEn || ""}`;
  const rate = String(baseRow?.general || "").trim().match(/(?:plus|\+)\s*(\d+(?:\.\d+)?)\s*%$/i);
  return baseRow?.htsno === baseCode && exclusionRow?.htsno === EXCLUSION_CODE
    && Number(rate?.[1]) === (baseCode === "9903.88.15" ? 7.5 : 25)
    && /Except as provided in headings?[^;]*\b9903\.88\.69\b/i.test(baseDescription)
    && /product of China/i.test(exclusionDescription)
    && /U\.S\.\s*note\s*20\s*\(vvv\)/i.test(exclusionDescription)
    && /^The duty provided in the applicable subheading\.?$/i.test(String(exclusionRow?.general || "").trim());
}

function buildUstr301ExclusionPrompt({ baseCode, exclusionCode, exclusionRow, productDigits }) {
  const knownPrompt = getKnownUstr301ExclusionPrompt(productDigits, exclusionCode, baseCode);
  return {
    code: exclusionCode,
    titleZh: knownPrompt?.titleZh || "产品排除",
    summaryZh: knownPrompt?.summaryZh
      || `${exclusionCode} 为 USTR 授予的 301 产品排除项；${baseCode} 描述中列明 “Except as provided” 的排除关系，命中时可申请不叠加对应 301 加征。`,
    conditionZh: knownPrompt?.conditionZh || "需确认商品描述、HTS 统计号、原产国、申报日期和 U.S. note 20 对应排除范围",
    expiryLabel: knownPrompt?.expiryLabel || normalizeUstrEntryDate(exclusionRow?.effectiveTo) || "未规定到期日",
    status: "possible",
    autoExempt: false,
    sourceUrl: knownPrompt
      ? OFFICIAL_SOURCES[0].url : `https://hts.usitc.gov/search?query=${encodeURIComponent(exclusionCode)}`
  };
}

function getKnownUstr301ExclusionPrompt(productDigits, exclusionCode, baseCode) {
  const listedExclusion = VERIFIED_PRODUCT_EXCLUSIONS.get(productDigits);
  if (listedExclusion && listedExclusion.baseCode === baseCode && exclusionCode === EXCLUSION_CODE) {
    return {
      titleZh: listedExclusion.conditionKey ? "产品条件排除" : "清单列名排除",
      summaryZh: `${listedExclusion.conditionKey ? listedExclusion.condition+"，归入" : "统计申报号"} ${listedExclusion.officialStatisticalNumber} 明确列入 ${listedExclusion.noteReference} 排除清单，符合条件时不叠加 ${listedExclusion.baseCode} 的 ${listedExclusion.baseCode === '9903.88.15' ? '7.5%' : '25%'}。`,
      conditionZh: `需确认商品正确归入 ${listedExclusion.displayHts}${listedExclusion.conditionKey ? "、商品为"+listedExclusion.condition : ""}、中国原产、美国消费入境/提取消费日期在 ${listedExclusion.from || VALID_FROM} 至 ${VALID_TO}（含当日），且已取得官方基础条款及排除条款`,
      expiryLabel: VALID_TO
    };
  }
  return null;
}
