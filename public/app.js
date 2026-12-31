import { assessOrigin, originScenario } from "./origin-estimate.js?v=20270101-20";
import { caseSources } from "./adcvd-index.js?v=20261231-12";
import { buildCaseIndex, filterCaseIndex } from "./case-review.js?v=20261231-14";
import { cbpSummary } from "./cbp-watch.js?v=20261231-14";
import { scopeRulingFor, caseAlert, instructionFor, subcaseNumber, companyRows, tableFor, depositContext, depositStage } from "./deposit-review.js?v=20261231-14";
import { pieceRule, combinedRate, productTitle, readLibrary, updateViewed } from "./product-view.js?v=20261231-16";
import { sourceHealth, htsFreshness, pendingCodes } from "./source-health.js?v=20261230-review-1";
import { flagGroups, noticesFor, flagReviewIssue, listUrl } from "./flag-evidence.js?v=20261231-15";
import { splitGuide, transferAlerts, transferEvidence, review232Transfers, compareNoteCoverage, noteLabels, notePdf } from "./hts-transfers.js?v=20270101-20";
import { easternDay, mpfSchedule, formalMpfAmount } from "./fee-schedule.js?v=20261228-1";
import { addItaCases, withAdCvdScopeUpdates } from "./adcvd-scope.js?v=20270101-19";
import {
  buildChineseSearchPlan,
  normalizeSearchText,
  splitSearchTerms
} from "./chinese-search-helper.js?v=20260729-full-category-search-3";
import {
  buildManualAssessmentState,
  calculateManualAssessments,
  formatFeeInputLabel,
  isManualAssessmentMatch,
  matchFeeRules
} from "./fee-rule-engine.js";
import {
  getCertificationStatusMeta,
  matchCertificationRules,
  summarizeCertificationMatches
} from "./certification-rule-engine.js?v=20261231-15";
import { expandChapter91StatisticalRows } from "./chapter91-statistical-notes.js?v=20260804-statistical-suffixes-1";
import {
  buildClassificationCandidates,
  expandHtsPrefixRows,
  getPreferredDescriptionZh,
  isUsableChineseDescription
} from "./description-helper.js?v=20261231-16";
import {
  matchForcedLaborExemptions
} from "./forced-labor-exemption-engine.js?v=20260810-forced-labor-display-1";
import {
  getSelectedVehicleChapter99Rules,
  NON_VEHICLE_DUTY_CHOICE,
  resolveVehiclePartsDutyChoice,
  VEHICLE_REMEDY_CHOICE_GROUP
} from "./vehicle-duty-choice-engine.js?v=20260801-vehicle-choice-1";
import { getChapterTitle } from "./chapter-titles.js?v=20260729-bilingual-chapters";
import { ustrHeadings, periodAgrees, resolveUstrReview, reviewUstrPeriod, applyChapter99ExclusionRules, listedExclusionHeading, conditionalExclusionFor } from "./ustr-301-exclusion-engine.js?v=20270101-release18";
import { rankHtsSearchCandidates } from "./search-ranking.js?v=20260729-relevance-ranking-1";
import {
  describeSection232Condition,
  selectSection232MetalCandidates
} from "./section232-metal-engine.js?v=20260826-wood-products-full-1";

const section122FallbackExclusionPrefixes = [
  "84713001",
  "84714101",
  "84714900",
  "84715001",
  "847141",
  "847149",
  "84716010",
  "84716020",
  "84716070",
  "84716080",
  "84716090",
  "84717010",
  "84717020",
  "84717030",
  "84717040",
  "84717050",
  "84717060",
  "84717090",
  "84718010",
  "84718040",
  "84718090",
  "84719000",
  "85171300",
  "85171400",
  "85176100",
  "85176200",
  "85176900",
  "85177100",
  "85411000",
  "85412100",
  "85412900",
  "85413000",
  "85414100",
  "85414910",
  "85414970",
  "85414980",
  "85414995",
  "85415100",
  "85415900",
  "85419000"
];

const originOptions = {
  CN: ["中国", "China"], VN: ["越南", "Vietnam"], IN: ["印度", "India"],
  MX: ["墨西哥", "Mexico"], CA: ["加拿大", "Canada"]
};
const state = {
  origin: "CN",
  originReport: null,
  legacyLookup: null,
  mode: "search",
  rows: [],
  visibleRows: [],
  searchRequest: 0,
  estimateDay: easternDay(new Date()),
  selected: null,
  dataKind: "",
  additionalDutyRequestId: 0,
  additionalDutyBreakdown: [],
  compoundGeneralDuty: null,
  cottonAssessmentRequestId: 0,
  baseRateMessage: "",
  cottonAssessment: null,
  feeMatches: [],
  certificationMatches: [],
  manualAssessments: {},
  transportMode: "ocean",
  clearanceMode: "t01",
  syncExpanded: false,
  lastQuery: "",
  lastChapter: "01",
  policyRules: null,
  forcedLaborExemptions: null,
  epaFlags: null,
  fdaFlags: null,
  fdaReview: null,
  section122ExclusionPrefixes: [...section122FallbackExclusionPrefixes],
  section122ExclusionsSource: "内置 Annex II 兜底清单",
  descriptionTranslations: new Map(),
  descriptionMethods: {},
  descriptionTranslationCoverage: null,
  vehicleDutySelections: new Map(),
  ustrProductConfirmations: new Map(),
  ustrExclusionRows: new Map(),
  chapters: []
};

const library = readLibrary();
const els = {
  originSelect: document.querySelector("#originSelect"),
  surchargeTitle: document.querySelector("#surchargeTitle"),
  generalTitle: document.querySelector("#generalTitle"),
  combinedTitle: document.querySelector("#combinedTitle"),
  originCalcPanel: document.querySelector("#originCalcPanel"),
  originHeading: document.querySelector("#originHeading"),
  originDate: document.querySelector("#originDate"),
  originInputs: document.querySelector("#originInputs"),
  originScenario: document.querySelector("#originScenario"),
  originDefault: document.querySelector("#originDefault"),
  originCharge: document.querySelector("#originCharge"),
  originAgreement: document.querySelector("#originAgreement"),
  originCondition: document.querySelector("#originCondition"),
  originValue: document.querySelector("#originValue"),
  originPiece: document.querySelector("#originPiece"),
  originQuantity: document.querySelector("#originQuantity"),
  originBaseLabel: document.querySelector("#originBaseLabel"),
  originBase: document.querySelector("#originBase"),
  originExtraLabel: document.querySelector("#originExtraLabel"),
  originExtra: document.querySelector("#originExtra"),
  originTotal: document.querySelector("#originTotal"),
  originMessage: document.querySelector("#originMessage"),
  originEvidence: document.querySelector("#originEvidence"),
  originDialog: document.querySelector("#originDialog"),
  originButton: document.querySelector("#originButton"),
  idleOrigin: document.querySelector("#idleOrigin"),
  translationLabel: document.querySelector("#translationLabel"),
  productEnglish: document.querySelector("#productEnglish"),
  pathCoverage: document.querySelector("#pathCoverage"),
  pathPreview: document.querySelector("#pathPreview"),
  pathLanguage: document.querySelector("#pathLanguage"),
  backToQuery: document.querySelector("#backToQuery"),
  pathCrumbs: document.querySelector("#pathCrumbs"),
  otherRates: document.querySelector("#otherRates"),
  sourceFold: document.querySelector("#sourceFold"),
  combinedUnit: document.querySelector("#combinedUnit"),
  unitRate: document.querySelector("#unitRate"),
  combinedRate: document.querySelector("#combinedRate"),
  adMatches: document.querySelector("#adMatches"),
  productSources: document.querySelector("#productSources"),
  riskSummary: document.querySelector("#riskSummary"),
  favoriteProduct: document.querySelector("#favoriteProduct"),
  copyProduct: document.querySelector("#copyProduct"),
  openLibrary: document.querySelector("#openLibrary"),
  libraryDialog: document.querySelector("#libraryDialog"),
  viewedList: document.querySelector("#viewedList"),
  clearViewed: document.querySelector("#clearViewed"),
  favoritesList: document.querySelector("#favoritesList"),
  actionMessage: document.querySelector("#actionMessage"),
  comparison: document.querySelector("#comparison"),
  pieceField: document.querySelector("#pieceField"),
  pieceNote: document.querySelector("#pieceNote"),
  pieceCount: document.querySelector("#pieceCount"),
  casePanel: document.querySelector("#casePanel"),
  caseSearch: document.querySelector("#caseSearch"),
  companySearch: document.querySelector("#companySearch"),
  caseCount: document.querySelector("#caseCount"),
  caseResults: document.querySelector("#caseResults"),
  reviewStatus: document.querySelector("#reviewStatus"),
  emptyRail: document.querySelector("#emptyRail"),
  railTabs: document.querySelector("#railTabs"),
  railCode: document.querySelector("#railCode"),
  railProduct: document.querySelector("#railProduct"),
  detailTab: document.querySelector("#detailTab"),
  calcTab: document.querySelector("#calcTab"),
  calcPanel: document.querySelector("#calcPanel"),
  detailPanel: document.querySelector("#detailPanel"),
  manualCalc: document.querySelector("#manualCalc"),
  closeManual: document.querySelector("#closeManual"),
  transportMode: document.querySelector("#transportMode"),
  mpfDate: document.querySelector("#mpfDate"),
  manualMpf: document.querySelector("#manualMpf"),
  idleEstimate: document.querySelector("#idleEstimate"),
  idleMpf: document.querySelector("#idleMpf"),
  feeReference: document.querySelector("#feeReference"),
  estimateNotice: document.querySelector("#estimateNotice"),
  specialFold: document.querySelector("#specialFold"),
  feeHint: document.querySelector("#feeHint"),
  releaseBadge: document.querySelector("#releaseBadge"),
  syncTime: document.querySelector("#syncTime"),
  refreshData: document.querySelector("#refreshData"),
  themeSwitcher: document.querySelector("#themeSwitcher"),
  syncCenter: document.querySelector("#syncCenter"),
  syncAutoStatus: document.querySelector("#syncAutoStatus"),
  syncToggle: document.querySelector("#syncToggle"),
  syncRefreshAll: document.querySelector("#syncRefreshAll"),
  syncSourceList: document.querySelector("#syncSourceList"),
  clearanceFee: document.querySelector("#clearanceFee"),
  searchTab: document.querySelector("#searchTab"),
  chapterTab: document.querySelector("#chapterTab"),
  searchForm: document.querySelector("#searchForm"),
  queryInput: document.querySelector("#queryInput"),
  quickQueries: document.querySelector("#quickQueries"),
  chapterTools: document.querySelector("#chapterTools"),
  chapterSelect: document.querySelector("#chapterSelect"),
  loadChapter: document.querySelector("#loadChapter"),
  chapterFilter: document.querySelector("#chapterFilter"),
  resultTitle: document.querySelector("#resultTitle"),
  resultCount: document.querySelector("#resultCount"),
  searchGuide: document.querySelector("#searchGuide"),
  resultsBody: document.querySelector("#resultsBody"),
  emptyState: document.querySelector("#emptyState"),
  classificationPath: document.querySelector("#classificationPath"),
  classificationPathList: document.querySelector("#classificationPathList"),
  miniGeneralRate: document.querySelector("#miniGeneralRate"),
  miniGeneralRateNote: document.querySelector("#miniGeneralRateNote"),
  surchargeRate: document.querySelector("#surchargeRate"),
  surchargeBreakdown: document.querySelector("#surchargeBreakdown"),
  restrictionList: document.querySelector("#restrictionList"),
  detailGeneral: document.querySelector("#detailGeneral"),
  detailSpecial: document.querySelector("#detailSpecial"),
  detailOther: document.querySelector("#detailOther"),
  detailUnits: document.querySelector("#detailUnits"),
  additionalDutyList: document.querySelector("#additionalDutyList"),
  certificationPanel: document.querySelector("#certificationPanel"),
  certificationSummary: document.querySelector("#certificationSummary"),
  certificationList: document.querySelector("#certificationList"),
  detailNotes: document.querySelector("#detailNotes"),
  customsValue: document.querySelector("#customsValue"),
  generalRate: document.querySelector("#generalRate"),
  compoundDutyPanel: document.querySelector("#compoundDutyPanel"),
  compoundDutyFormula: document.querySelector("#compoundDutyFormula"),
  watchQuantity: document.querySelector("#watchQuantity"),
  watchCaseValue: document.querySelector("#watchCaseValue"),
  watchStrapValue: document.querySelector("#watchStrapValue"),
  watchBatteryValue: document.querySelector("#watchBatteryValue"),
  compoundDutyNotice: document.querySelector("#compoundDutyNotice"),
  additionalRate: document.querySelector("#additionalRate"),
  specificDuty: document.querySelector("#specificDuty"),
  mpfEnabled: document.querySelector("#mpfEnabled"),
  mpfRate: document.querySelector("#mpfRate"),
  mpfMin: document.querySelector("#mpfMin"),
  mpfMax: document.querySelector("#mpfMax"),
  hmfEnabled: document.querySelector("#hmfEnabled"),
  hmfRate: document.querySelector("#hmfRate"),
  cottonFeeEnabled: document.querySelector("#cottonFeeEnabled"),
  cottonFeeRate: document.querySelector("#cottonFeeRate"),
  cottonWeightKg: document.querySelector("#cottonWeightKg"),
  adCvdRate: document.querySelector("#adCvdRate"),
  cvdRate: document.querySelector("#cvdRate"),
  adBasis: document.querySelector("#adBasis"),
  adWeightKg: document.querySelector("#adWeightKg"),
  adWeightField: document.querySelector("#adWeightField"),
  adValueLabel: document.querySelector("#adValueLabel"),
  exciseAmount: document.querySelector("#exciseAmount"),
  pgaFeeAmount: document.querySelector("#pgaFeeAmount"),
  feeMatchPanel: document.querySelector("#feeMatchPanel"),
  feeMatchList: document.querySelector("#feeMatchList"),
  manualAssessmentPanel: document.querySelector("#manualAssessmentPanel"),
  manualAssessmentList: document.querySelector("#manualAssessmentList"),
  baseDuty: document.querySelector("#baseDuty"),
  extraDuty: document.querySelector("#extraDuty"),
  additionalDutySplit: document.querySelector("#additionalDutySplit"),
  fees: document.querySelector("#fees"),
  specialAssessments: document.querySelector("#specialAssessments"),
  clearanceFeeOutput: document.querySelector("#clearanceFeeOutput"),
  totalDuty: document.querySelector("#totalDuty"),
  taxBreakdown: document.querySelector("#taxBreakdown"),
  assessmentNotice: document.querySelector("#assessmentNotice"),
  calcMessage: document.querySelector("#calcMessage")
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});

const staticRuntime = {
  enabled: false,
  checkedDynamicApi: false,
  cache: new Map()
};

const adCvdHtsAliasRules = [
  {
    source: "3907600030",
    aliases: ["39076100", "3907610010", "3907610050", "39076900", "3907690010", "3907690050"],
    note: "PET resin AD/CVD orders use current HTSUS 3907.61.00.00 / 3907.69.00.00; older local data used 3907.60.00.30."
  }
];

const searchHistoryStorageKey = "hts-clearance-search-history";
const searchHistoryLimit = 8;

const dutyRuleCatalog = {
  "9903.88.04": {
    group: "301",
    label: "301-对中加征",
    shortLabel: "301",
    rate: 25,
    autoApply: true,
    summaryZh: "301 对中国原产商品加征，编码 9903.88.04，当前税率 +25%。",
    exemptionStatus: "需复核",
    note: "USITC Chapter 99 U.S. note 20(g) 覆盖的中国原产商品附加税；需确认排除统计号和原产国。"
  },
  "9903.88.15": {
    group: "301",
    label: "301-对中加征",
    shortLabel: "301",
    rate: 7.5,
    autoApply: true,
    summaryZh: "301 对中国原产商品加征，常见编码 9903.88.15，当前税率 +7.5%。",
    exemptionStatus: "需复核",
    note: "中国原产商品常见加征规则，需确认排除清单和原产国。"
  },
  "9903.05.31": {
    group: "301",
    label: "新301-强迫劳动",
    shortLabel: "新301",
    rate: 12.5,
    autoApply: true,
    summaryZh: "新301强迫劳动最终行动，中国原产商品对应 9903.05.31，当前税率 +12.5%。",
    exemptionStatus: "条件适用",
    note: "适用于 2026-07-24 00:01 美东后申报的中国原产商品；9903.05.85-9903.05.92 所列排除项需人工复核。"
  },
  "9903.03.01": {
    group: "122",
    label: "122-临时关税",
    shortLabel: "122",
    rate: 10,
    autoApply: true,
    summaryZh: "122 临时关税，编码 9903.03.01，当前税率 +10%。",
    exemptionStatus: "条件豁免",
    note: "临时附加税规则，需按当前申报日期和豁免项复核。"
  },
  "232-steel-aluminum": {
    group: "232",
    label: "232-钢铁铝加征",
    shortLabel: "232",
    rate: null,
    autoApply: false,
    summaryZh: "232 钢铁/铝及衍生品加征，需按材质与具体 9903 编码确认税率。",
    exemptionStatus: "需确认",
    note: "钢、铝及衍生品存在多组 Chapter 99 编码，需按材质、原产国和具体子目确认。"
  }
};

const temporary122Policy = {
  code: "9903.03.01",
  effectiveFrom: "2026-02-24T05:01:00.000Z",
  effectiveTo: "2026-07-24T04:01:00.000Z",
  sourceName: "CBP CSMS #67844987",
  sourceUrl: "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/40b3b7b"
};

const forcedLabor301Policy = {
  code: "9903.05.31",
  effectiveFrom: "2026-07-24T04:01:00.000Z",
  country: "China",
  sourceName: "USTR Section 301 Forced Labor Final Action",
  sourceUrl: "https://ustr.gov/sites/default/files/files/Press/Releases/2026/FLIP%20301%20Investigation%20Final%20Action%20FRN%207-23-26%20FINAL.pdf"
};

const supplementalChapter99Rows = [
  {
    htsno: "9903.05.31",
    statisticalSuffix: "",
    description: "Except for products described in headings 9903.05.85-9903.05.92, articles the product of China, as provided for in U.S. note 52 to this subchapter",
    descriptionEn: "Except for products described in headings 9903.05.85-9903.05.92, articles the product of China, as provided for in U.S. note 52 to this subchapter",
    descriptionZh: "除 9903.05.85-9903.05.92 所列产品外，中国原产商品按美国注释 52 适用新301强迫劳动附加税。",
    indent: 0,
    units: [],
    general: "The duty provided in the applicable subheading + 12.5%",
    special: "The duty provided in the applicable subheading + 12.5%",
    other: "The duty provided in the applicable subheading + 12.5%",
    additionalDuties: "",
    additionalDutyCodes: [],
    quotaQuantity: "",
    effectivePeriod: "Effective for covered goods entered for consumption on or after 2026-07-24 00:01 EDT.",
    footnotes: [],
    superior: false,
    unique: false,
    status: "",
    sourceName: forcedLabor301Policy.sourceName,
    sourceUrl: forcedLabor301Policy.sourceUrl
  }
];

const fallbackPolicyRules = {
  generatedAt: "",
  status: "fallback",
  defaultOriginCountry: "China",
  rules: [
    {
      id: "section122-temporary-99030301",
      program: "section122",
      policyType: "temporarySurcharge",
      group: "122",
      label: "122-临时关税",
      shortLabel: "122",
      code: temporary122Policy.code,
      rate: dutyRuleCatalog[temporary122Policy.code].rate,
      country: "Any",
      originCountries: ["Any"],
      defaultApply: true,
      autoApply: true,
      effectiveFrom: temporary122Policy.effectiveFrom,
      effectiveTo: temporary122Policy.effectiveTo,
      sourceName: temporary122Policy.sourceName,
      sourceUrl: temporary122Policy.sourceUrl,
      summaryZh: dutyRuleCatalog[temporary122Policy.code].summaryZh,
      exemptionStatus: dutyRuleCatalog[temporary122Policy.code].exemptionStatus,
      note: dutyRuleCatalog[temporary122Policy.code].note,
      chapter99Row: null
    },
    {
      id: "section301-forced-labor-china-99030531",
      program: "section301",
      policyType: "forcedLabor",
      group: "301",
      label: "新301-强迫劳动",
      shortLabel: "新301",
      code: forcedLabor301Policy.code,
      rate: dutyRuleCatalog[forcedLabor301Policy.code].rate,
      country: forcedLabor301Policy.country,
      originCountries: [forcedLabor301Policy.country],
      defaultApply: true,
      autoApply: true,
      effectiveFrom: forcedLabor301Policy.effectiveFrom,
      effectiveTo: "",
      sourceName: forcedLabor301Policy.sourceName,
      sourceUrl: forcedLabor301Policy.sourceUrl,
      summaryZh: dutyRuleCatalog[forcedLabor301Policy.code].summaryZh,
      exemptionStatus: dutyRuleCatalog[forcedLabor301Policy.code].exemptionStatus,
      note: dutyRuleCatalog[forcedLabor301Policy.code].note,
      chapter99Row: supplementalChapter99Rows[0]
    }
  ],
  supplementalChapter99Rows
};

const vehiclePartsSection232Options = [
  {
    listId: "automobile",
    code: "9903.94.05",
    rate: 25,
    autoApply: true,
    choiceGroup: "vehicle-parts-section232",
    choiceRank: 1,
    label: "232-汽车零配件",
    materialCode: "automobile-parts",
    materialLabel: "汽车零配件",
    shortLabel: "汽车零配件",
    context: "Automobile parts, as provided for in U.S. note 33 to Chapter 99."
  },
  {
    listId: "automobile",
    code: "9903.94.06",
    rate: 0,
    autoApply: false,
    choiceGroup: "vehicle-parts-section232",
    choiceRank: 1.5,
    label: "232-汽车零配件条件免加征",
    materialCode: "automobile-parts-zero-duty",
    materialLabel: "USMCA/非乘用轻卡条件",
    shortLabel: "232免加征",
    context: "Articles provided for in U.S. note 33(h) to Chapter 99, including qualifying USMCA entries or listed articles not used as passenger automobile or light truck parts."
  },
  {
    listId: "mhdv",
    code: "9903.74.08",
    rate: 25,
    autoApply: false,
    choiceGroup: "vehicle-parts-section232",
    choiceRank: 2,
    label: "232-重型汽车零配件",
    materialCode: "heavy-duty-vehicle-parts",
    materialLabel: "重型汽车零配件",
    shortLabel: "重型车零配件",
    context: "Medium- and heavy-duty vehicle parts, as provided for in U.S. note 38 to Chapter 99."
  }
];

const vehiclePartsSection232CodeSet = new Set(vehiclePartsSection232Options.map((option) => option.code));

const china301Note20gSeatingOverrides = [
  {
    prefix: "94016140",
    code: "9903.88.04",
    exclude: ["9401614001"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.61.40, except statistical reporting number 9401.61.4001."
  },
  {
    prefix: "94016960",
    code: "9903.88.04",
    exclude: ["9401696001"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.69.60, except statistical reporting number 9401.69.6001."
  },
  {
    prefix: "94017100",
    code: "9903.88.04",
    exclude: ["9401710001", "9401710005", "9401710006", "9401710007"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.71.00 with statistical reporting number exclusions."
  },
  {
    prefix: "94017900",
    code: "9903.88.04",
    exclude: ["9401790001", "9401790002", "9401790003", "9401790004"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.79.00 with statistical reporting number exclusions."
  },
  {
    prefix: "94018020",
    code: "9903.88.04",
    exclude: ["9401802001"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.80.20, except statistical reporting number 9401.80.2001."
  },
  {
    prefix: "94018040",
    code: "9903.88.04",
    exclude: ["9401804001"],
    note: "USITC Chapter 99 U.S. note 20(g) lists 9401.80.40, except statistical reporting number 9401.80.4001."
  }
];

const section232WoodProductRules = [
  {
    code: "9903.76.01",
    rate: 10,
    prefixes: [
      "44031100",
      "44032101",
      "44032201",
      "44032301",
      "44032401",
      "44032501",
      "44032601",
      "44039901",
      "44061100",
      "44069100",
      "44071100",
      "44071200",
      "44071300",
      "44071400",
      "44071900"
    ],
    label: "232-木制品",
    material: {
      code: "softwood-timber-lumber",
      label: "软木/木材",
      shortLabel: "木材",
      detailLabel: "软木木材及木材产品"
    },
    context: "Softwood timber and lumber products, as provided for in U.S. note 37 to Chapter 99.",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/3f69699",
    summaryZh: "232 木制品 9903.76.01 命中软木木材及木材产品清单，适用于中国等来源时，税率 +10%。",
    note: "CBP CSMS #66492057 / Proclamation 10976 列明该软木木材清单；需按实际木材品类及原产国复核。"
  },
  {
    code: "9903.76.02",
    rate: 25,
    prefixes: ["9401614011", "9401614031", "9401616011", "9401616031"],
    label: "232-木制品",
    material: {
      code: "upholstered-wood-furniture",
      label: "软包木框家具",
      shortLabel: "木制品",
      detailLabel: "软包木框家具"
    },
    context: "Upholstered wooden furniture products, as provided for in U.S. note 37 to Chapter 99.",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/3f69699",
    summaryZh: "232 木制品 9903.76.02 命中软包木框家具清单，适用于中国等非英国、欧盟、日本来源时，税率 +25%。",
    note: "CBP CSMS #66492057 / Proclamation 10976 列明 9401.61.4011、9401.61.4031、9401.61.6011 和 9401.61.6031；英国、欧盟、日本来源需核对对应国家专属分支。"
  },
  {
    code: "9903.76.03",
    rate: 25,
    prefixes: ["9403409060", "9403608093", "9403910080"],
    label: "232-木制品",
    material: {
      code: "kitchen-cabinet-vanity-parts",
      label: "橱柜/浴室柜及零件",
      shortLabel: "木制品",
      detailLabel: "厨房橱柜、浴室柜及其零件"
    },
    context: "Completed kitchen cabinets and vanities and their parts, as provided for in U.S. note 37 to Chapter 99.",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/3f69699",
    summaryZh: "232 木制品 9903.76.03 命中已完成厨房橱柜、浴室柜及其零件清单，适用于中国等非英国、欧盟、日本来源时，税率 +25%。",
    note: "CBP CSMS #66492057 / Proclamation 10976 列明 9403.40.9060、9403.60.8093 和 9403.91.0080；若商品并非已完成橱柜、浴室柜或其零件，应复核 9903.76.04 的 0% 条件分支。"
  }
];
const themeStorageKey = "hts-clearance-theme-v1";
const supportedThemes = new Set(["cloud", "lake", "mint"]);

init();

async function init() {
  initTheme();
  initSyncPanel();
  bindEvents();
  renderSearchHistory();
  if (shouldUseStaticApi()) els.syncRefreshAll.textContent = "重新加载已发布数据";
  els.hmfEnabled.checked = true;
  els.mpfDate.value = easternDay();
  updateMpf();
  showSearchPrompt();
  await Promise.all([
    loadStatus().catch(() => { els.releaseBadge.textContent = "税表版本读取失败"; }),
    loadChapters().catch(() => { els.chapterSelect.innerHTML = "<option>章节目录加载失败</option>"; }),
    loadSyncStatus(),
    loadPolicyRules(),
    loadUstrExclusionRows(),
    loadForcedLaborExemptions(),
    loadSection122Exclusions(),
    loadDescriptionTranslations()
  ]);
  setInterval(async () => {
    await refreshEstimateDay();
    await loadSyncStatus(true);
  }, 60 * 1000);
  window.addEventListener("pageshow", refreshEstimateDay);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshEstimateDay();
  });
  calculate();
}

async function refreshEstimateDay() {
  if (state.origin !== "CN" && Date.now() >= state.originReport?.staleAt) renderOriginEstimate();
  const today = easternDay(new Date());
  if (today === state.estimateDay) return;
  state.estimateDay = today;
  renderReleaseLabel();
  if (state.origin !== "CN" && state.originReport) renderOriginEstimate();
  await refreshSelectedEstimate("美东日期已变更");
}

async function refreshSelectedEstimate(reason) {
  if (state.origin !== "CN") return;
  if (state.visibleRows.length) renderRows(state.visibleRows);
  const row = state.selected;
  if (!row) return;
  const auto = roundRate(state.additionalDutyBreakdown.reduce((n,item)=>n + item.rate,0));
  const manual = !state.dutyPending && readNumber(els.additionalRate) !== auto ? els.additionalRate.value : null;
  const request = state.additionalDutyRequestId + 1;
  await loadAdditionalDuties(row);
  if (request !== state.additionalDutyRequestId || state.selected !== row || manual === null) return;
  els.additionalRate.value = manual;
  els.calcMessage.textContent += " " + reason + "，已保留手动附加税率，请对照新小计核实。";
  calculate();
}

function getUstrExclusionContext(row) {
  return {
    originCountry: state.policyRules?.defaultOriginCountry || fallbackPolicyRules.defaultOriginCountry,
    referenceDate: new Date(),
    periods: state.ustrPeriods,
    periodIssue: state.ustrPeriodIssue,
    productConditions: row ? state.ustrProductConfirmations.get(rowKey(row)) || {} : {}
  };
}

function chapter99Index(rows) {
  const index = new Map();
  for (const row of rows || []) {
    const code = row.htsno;
    if (Object.hasOwn(ustrHeadings, code) && index.has(code)) {
      index.set(code, {...index.get(code), duplicateHeading:true});
    } else index.set(code, row);
  }
  return index;
}

async function loadUstrExclusionRows(force = false) {
  state.ustrExclusionRows = new Map();
  try {
    const data = await api(`/api/additional-duties?codes=9903.88.01,9903.88.02,9903.88.03,9903.88.15,9903.88.69,9903.88.70${force ? "&refresh=1" : ""}`);
    state.ustrExclusionRows = chapter99Index(data.value);
  } catch (error) {
    console.warn(`USTR exclusion headings unavailable: ${error.message}`);
  }
}

async function loadSection122Exclusions(force = false) {
  if (Date.now() >= Date.parse(temporary122Policy.effectiveTo)) return;
  try {
    const data = await loadStaticData("section122-exclusions.json", force);
    const codes = (data.codes || [])
      .map(normalizeStaticHtsDigits)
      .filter((code) => code.length >= 4);
    if (!codes.length) {
      return;
    }
    state.section122ExclusionPrefixes = [...new Set([...section122FallbackExclusionPrefixes, ...codes])]
      .sort((a, b) => b.length - a.length || a.localeCompare(b));
    state.section122ExclusionsSource = data.sourceName || "Section 122 Annex II exclusion list";
  } catch (error) {
    console.warn(`Section 122 exclusion list unavailable: ${error.message}`);
  }
}

async function loadPolicyRules(force = false) {
  try {
    const data = await loadStaticData("policy-rules.json", force);
    state.policyRules = normalizePolicyRulesSnapshot(data);
  } catch (error) {
    console.warn(`Policy rule monitor unavailable: ${error.message}`);
    state.policyRules = normalizePolicyRulesSnapshot(fallbackPolicyRules);
  }
}

async function loadForcedLaborExemptions(force = false) {
  try {
    const data = await loadStaticData("forced-labor-exemptions.json", force);
    state.forcedLaborExemptions = data?.rules ? data : null;
  } catch (error) {
    state.forcedLaborExemptions = null;
    console.warn(`Forced-labor Section 301 exclusions unavailable: ${error.message}`);
  }
}

async function loadFdaFlags(force = false) {
  try {
    const data = await loadStaticData("fda-flags.json", force);
    state.fdaFlags = data?.codes ? data : null;
  } catch (error) {
    state.fdaFlags = null;
    console.warn(`FDA FD flag list unavailable: ${error.message}`);
  }
}

async function loadEpaFlags(force = false) {
  try {
    const data = await loadStaticData("epa-flags.json", force);
    state.epaFlags = data?.codes ? data : null;
  } catch (error) {
    state.epaFlags = null;
    console.warn(`EPA EP3/EP5 flag lists unavailable: ${error.message}`);
  }
}

function normalizePolicyRulesSnapshot(data = {}) {
  return {
    ...fallbackPolicyRules,
    ...data,
    rules: Array.isArray(data.rules) && data.rules.length ? data.rules : fallbackPolicyRules.rules,
    supplementalChapter99Rows: Array.isArray(data.supplementalChapter99Rows) && data.supplementalChapter99Rows.length
      ? data.supplementalChapter99Rows
      : fallbackPolicyRules.supplementalChapter99Rows
  };
}

function setRail(view) {
  const idle = view === "idle";
  const manual = view === "manual";
  els.emptyRail.classList.toggle("hidden", !idle);
  els.railTabs.classList.toggle("hidden", idle || manual);
  els.detailPanel.classList.toggle("hidden", view !== "detail");
  els.calcPanel.classList.toggle("hidden", state.origin !== "CN" || idle || view === "detail");
  els.originCalcPanel.classList.toggle("hidden", state.origin === "CN" || view !== "calc");
  els.closeManual.classList.toggle("hidden", !manual);
  els.railCode.textContent = state.selected?.htsno || "";
  for (const [button, key] of [[els.detailTab, "detail"], [els.calcTab, "calc"]]) {
    button.classList.toggle("active", key === view);
    button.setAttribute("aria-pressed", String(key === view));
  }
}

function updateMpf() {
  const rule = mpfSchedule(els.mpfDate.value);
  const manual = els.manualMpf.checked;
  for (const [field, key] of [[els.mpfRate, "rate"], [els.mpfMin, "min"], [els.mpfMax, "max"]]) {
    field.readOnly = !manual;
    if (!manual) field.value = !rule ? "" : key === "rate" ? String(rule.rate) : rule[key].toFixed(2);
  }
  const today = mpfSchedule(easternDay());
  els.idleMpf.textContent = today
    ? `499 MPF · 正式报关 FY${today.fiscalYear} ｜ ${today.rate}% · ${money.format(today.min)} 至 ${money.format(today.max)}`
    : "499 MPF 暂无已核实的本财年标准，请复核 CBP 公告。";
  calculate();
}

function showFeeReference() {
  const rule = mpfSchedule(els.mpfDate.value);
  const manual = els.manualMpf.checked;
  const enabled = els.mpfEnabled.checked;
  const invalid = enabled && (manual
    ? [els.mpfRate, els.mpfMin, els.mpfMax].some(field => !field.value || !(Number(field.value) >= 0))
      || +els.mpfMax.value < +els.mpfMin.value || +els.mpfMax.value === 0
    : !rule);
  const summary = !enabled ? "499 MPF 未启用" : invalid
    ? manual ? "请检查 MPF 费率与上下限" : "计费日期无已核实的 MPF 标准，请复核或手动设置"
    : `499 MPF · ${manual ? "手动" : "FY" + rule.fiscalYear} · ${+els.mpfRate.value}% · ${money.format(+els.mpfMin.value)} – ${money.format(+els.mpfMax.value)}`;
  els.feeReference.innerHTML = escapeHtml(summary) +
    (rule && !manual && enabled ? ` <a href="${rule.url}" target="_blank" rel="noopener noreferrer">CBP 公告</a>` : "") +
    `<br>501 HMF · ${els.hmfEnabled.checked ? formatRateNumber(readNumber(els.hmfRate)) + "%" : "未启用"}`;
  els.feeReference.classList.toggle("needs-review", invalid);
  return !invalid;
}

function clearEstimate(message) {
  els.estimateNotice.textContent = message;
  for (const field of [els.baseDuty, els.extraDuty, els.fees, els.specialAssessments, els.clearanceFeeOutput, els.totalDuty]) {
    field.textContent = "—";
  }
  renderAdditionalDutySplit([]);
  els.taxBreakdown.textContent = message;
}

function resetAdBasis() {
  const kg = els.adBasis.value === "kg";
  els.adValueLabel.textContent = kg ? "反倾销 AD 美元/公斤" : "反倾销 AD %";
  els.adWeightField.classList.toggle("hidden", !kg);
  els.adWeightKg.value = "0";
  els.adCvdRate.value = "0";
}

function resetProductInputs() {
  state.originReport = null;
  els.adBasis.value = "percent";
  resetAdBasis();
  state.currentResult = null;
  state.piece = null;
  els.pieceCount.value = "";
  els.pieceField.classList.add("hidden");
  state.dutyPending = false;
  state.dutyError = false;
  state.adAlert = "";
  for (const input of [els.generalRate, els.additionalRate, els.specificDuty, els.adCvdRate, els.cvdRate,
    els.cottonWeightKg, els.pgaFeeAmount, els.exciseAmount, els.watchQuantity, els.watchCaseValue,
    els.watchStrapValue, els.watchBatteryValue]) input.value = "0";
  els.specialFold.open = false;
}

function bindEvents() {
  bindProductActions();
  els.originScenario.addEventListener("change",renderOriginEstimate);
  els.originValue.addEventListener("input",renderOriginEstimate);
  els.originQuantity.addEventListener("input",renderOriginEstimate);
  els.detailTab.addEventListener("click", () => setRail("detail"));
  els.calcTab.addEventListener("click", () => {
    setRail("calc");
    if (state.origin !== "CN") els.railTabs.parentElement.scrollIntoView({block:"start"});
  });
  els.manualCalc.addEventListener("click", () => {
    resetProductInputs();
    els.calcMessage.textContent = "手动试算不自动匹配税号、豁免和专项税费。";
    setRail("manual");
    calculate();
  });
  els.closeManual.addEventListener("click", () => setRail("idle"));
  els.mpfDate.addEventListener("change", updateMpf);
  els.manualMpf.addEventListener("change", updateMpf);
  els.transportMode.addEventListener("change", () => {
    state.transportMode = els.transportMode.value;
    els.hmfEnabled.checked = state.transportMode === "ocean";
    if (state.selected) updateFeeRuleMatches(state.selected, { preserveManualValues: true });
    calculate();
  });
  els.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    search(els.queryInput.value.trim(), !shouldUseStaticApi());
  });

  els.searchGuide.addEventListener("click", event => {
    const code = event.target.closest("[data-successor]")?.dataset.successor;
    if (code && splitGuide(state.lastQuery)?.options.some(option=>option.code===code)) search(code);
  });
  els.quickQueries.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-history-delete]");
    if (deleteButton) {
      event.preventDefault();
      event.stopPropagation();
      removeSearchHistory(deleteButton.dataset.historyDelete);
      return;
    }

    const queryButton = event.target.closest("[data-history-query]");
    if (queryButton) {
      const query = queryButton.dataset.historyQuery;
      els.queryInput.value = query;
      setMode("search");
      search(query, !shouldUseStaticApi());
    }
  });

  els.searchTab.addEventListener("click", () => setMode("search"));
  els.chapterTab.addEventListener("click", () => setMode("chapter"));
  els.themeSwitcher?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme]");
    if (button) {
      setTheme(button.dataset.theme, { persist: true });
    }
  });
  els.loadChapter.addEventListener("click", () => loadChapter(els.chapterSelect.value, true));
  els.chapterSelect.addEventListener("change", () => loadChapter(els.chapterSelect.value, true));
  els.chapterFilter.addEventListener("input", filterChapterRows);
  els.refreshData.addEventListener("click", refreshData);
  els.casePanel.addEventListener("toggle", () => {
    if (els.casePanel.open) loadCasePanel();
  });
  els.adBasis.addEventListener("change", ()=>{
    resetAdBasis();
    calculate();
  });
  els.caseSearch.addEventListener("input", renderCasePanel);
  els.companySearch.addEventListener("input", renderCasePanel);
  els.adMatches.addEventListener("input", event=>{
    const field=event.target.closest("[data-deposit-filter]");
    if (!field) return;
    const panel=field.closest(".deposit-review");
    const review={id:field.dataset.depositFilter, number:field.dataset.notice};
    const rows=companyRows(review);
    const selected=new Set(companyRows(review,field.value));
    const list=panel.querySelector(".deposit-companies");
    [...list.children].forEach((item,i)=>{ item.hidden=!selected.has(rows[i]); });
    list.hidden=!selected.size;
    list.scrollTop=0;
    const group=panel.querySelector(".deposit-group");
    if (group) group.hidden=!!field.value.trim();
    panel.querySelector(".deposit-missing").hidden=!!selected.size;
  });
  els.syncToggle.addEventListener("click", () => setSyncExpanded(!state.syncExpanded, { persist: true }));
  els.syncRefreshAll.addEventListener("click", () => refreshSyncSource("all"));
  els.syncSourceList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sync-source]");
    if (button) {
      refreshSyncSource(button.dataset.syncSource);
    }
  });
  els.manualAssessmentList.addEventListener("input", handleManualAssessmentInput);
  els.manualAssessmentList.addEventListener("change", handleManualAssessmentInput);
  els.restrictionList.addEventListener("change", handleVehicleDutyChoiceChange);
  els.restrictionList.addEventListener("change", handleUstrProductConditionChange);

  [
    els.customsValue,
    els.generalRate,
    els.pieceCount,
    els.watchQuantity,
    els.watchCaseValue,
    els.watchStrapValue,
    els.watchBatteryValue,
    els.additionalRate,
    els.specificDuty,
    els.mpfEnabled,
    els.mpfRate,
    els.mpfMin,
    els.mpfMax,
    els.hmfEnabled,
    els.hmfRate,
    els.cottonFeeEnabled,
    els.cottonFeeRate,
    els.cottonWeightKg,
    els.adCvdRate,
    els.adWeightKg,
    els.cvdRate,
    els.exciseAmount,
    els.pgaFeeAmount,
    els.clearanceFee
  ].filter(Boolean).forEach((input) => input.addEventListener("input", calculate));
}

function initTheme() {
  let storedTheme = "cloud";
  try {
    storedTheme = localStorage.getItem(themeStorageKey) || "cloud";
  } catch {
    // Keep the default theme when browser storage is unavailable.
  }
  setTheme(supportedThemes.has(storedTheme) ? storedTheme : "cloud");
}

function setTheme(theme, { persist = false } = {}) {
  const nextTheme = supportedThemes.has(theme) ? theme : "cloud";
  document.documentElement.dataset.theme = nextTheme;
  els.themeSwitcher?.querySelectorAll("[data-theme]").forEach((button) => {
    const isActive = button.dataset.theme === nextTheme;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  if (persist) {
    try {
      localStorage.setItem(themeStorageKey, nextTheme);
    } catch {
      // Theme persistence is optional when browser storage is unavailable.
    }
  }
}

async function loadDescriptionTranslations(force = false) {
  try {
    const data = await loadStaticData("translations.json", force);
    state.descriptionTranslations = new Map(
      Object.entries(data.values || {})
        .filter(([description, translation]) => isUsableChineseDescription(translation, description))
    );
    state.descriptionTranslationCoverage = data.coverage || null;
    state.descriptionMethods = data.methods || {};
  } catch (error) {
    state.descriptionTranslations = new Map();
    state.descriptionTranslationCoverage = null;
    state.descriptionMethods = {};
    console.warn(`Description translation cache unavailable: ${error.message}`);
  }
}

function setMode(mode) {
  state.mode = mode;
  const isSearch = mode === "search";
  els.searchTab.classList.toggle("active", isSearch);
  els.chapterTab.classList.toggle("active", !isSearch);
  els.searchTab.setAttribute("aria-selected", String(isSearch));
  els.chapterTab.setAttribute("aria-selected", String(!isSearch));
  els.searchForm.classList.toggle("hidden", !isSearch);
  els.chapterTools.classList.toggle("hidden", isSearch);

  if (!isSearch && state.dataKind !== "chapter") {
    loadChapter(state.lastChapter, true);
  }
}

function initSyncPanel() {
  const saved = localStorage.getItem("hts-sync-expanded");
  setSyncExpanded(saved === "true", { persist: false });
}

function setSyncExpanded(expanded, options = {}) {
  state.syncExpanded = Boolean(expanded);
  els.syncCenter.classList.toggle("collapsed", !state.syncExpanded);
  els.syncToggle.textContent = state.syncExpanded ? "收起详情" : "展开详情";
  els.syncToggle.setAttribute("aria-expanded", String(state.syncExpanded));
  els.syncSourceList.setAttribute("aria-hidden", String(!state.syncExpanded));

  if (options.persist) {
    localStorage.setItem("hts-sync-expanded", String(state.syncExpanded));
  }
}

function annualPreview(release) {
  return /^\d{4}HTSBasic$/.test(release) && easternDay(new Date()) < release.slice(0,4)+"-01-01";
}

function renderReleaseLabel() {
  if (state.releaseLabel) els.releaseBadge.textContent = state.releaseLabel +
    (annualPreview(state.htsRelease) ? " · 新版预览，请按美国入境日期核对当期税表" : "");
}

async function loadStatus(force = false) {
  const data = await api(`/api/status${force ? "?refresh=1" : ""}`);
  const release = data.release || {};
  state.htsRelease = release.name;
  state.releaseLabel = release.description || release.title || release.name || "USITC HTS";
  renderReleaseLabel();
  els.syncTime.textContent = `税表全量获取 ${formatTime(data.fetchedAt)}`;
}

// Keep an explicit conflict across a failed refresh. A notice timeout alone
// must not change the rate. Refresh the selected item only on evidence changes.
async function refreshRuleEvidence() {
  const notes = state.syncSources?.find(s=>s.id==="section232")?.audit?.noteTables;
  const issues = Object.keys(ustrHeadings).map(code=>reviewUstrPeriod(state.review, Date.now(), code).issue);
  const key = JSON.stringify([state.ustrPeriods, issues, notes]);
  if (key === state.ruleEvidenceKey) return;
  state.ruleEvidenceKey = key;
  if (state.selected || state.visibleRows.length) await refreshSelectedEstimate("官方核对状态已变更");
}

async function resolvePageReview(data, record) {
  if (!record || !data.staticMode) return resolveUstrReview(record);
  const expectedAt = data.sources?.find(s=>s.id==="chapter99")?.state?.detail?.fetchedAt;
  let chapter = await loadStaticData("chapter99.json").catch(()=>null);
  if (expectedAt && chapter && chapter.generatedAt !== expectedAt) {
    // A scheduled update can advance the manifest while the tab stays open.
    // Refresh only the changed chapter, not the entire HTS catalogue.
    chapter = await loadStaticData("chapter99.json",true).catch(()=>null);
    if (chapter?.generatedAt === expectedAt) await loadUstrExclusionRows();
  }
  return resolveUstrReview(record,chapter,expectedAt);
}

async function loadSyncStatus(refresh = false) {
  try {
    const [data, record] = await Promise.all([
      api(refresh ? "/api/sync/status?refresh=1" : "/api/sync/status"),
      loadStaticData("source-review.json", refresh).catch(() => null),
      !refresh && !state.epaFlags && loadEpaFlags(),
      !refresh && !state.fdaFlags && loadFdaFlags()
    ]);
    const review = await resolvePageReview(data,record);
    state.review = review;
    // An outage cannot erase a known conflict or grant a new exclusion.
    if (review) {
      state.ustrPeriods = review.chapter99Periods;
      state.ustrPeriodIssue = review.sharedIssue;
    }
    let fdaReview = null;
    for (const source of data.sources || []) {
      const check = review?.checks?.[source.id.startsWith("adcvd") ? "adcvd" : source.id === "chinaTariffs301" ? "ustr301" : source.id];
      source.checkFailed = Boolean(check?.failedAt);
      if (flagGroups[source.id]) {
        const snapshot = state[source.id], detail = source.state?.detail;
        source.reviewIssue = source.state?.status!=="ok" || source.audit?.invalid || detail?.retainedPreviousRows ||
          (data.staticMode && detail?.fetchedAt!==snapshot?.generatedAt) ? "源表版本待核" :
          flagReviewIssue(source.id, check, snapshot, Date.now());
        if (source.id==="fdaFlags" && !source.reviewIssue) fdaReview = check;
      }
      if (source.id === "section232" && data.staticMode && source.audit) {
        const noteTables = transferEvidence(check, data.release, Date.now(), source.audit);
        source.audit = review232Transfers(source.audit,noteTables);
        source.reviewIssue = noteTables ? "" : "第 99 章换号待核";
      }
      if (source.id === "chinaTariffs301") {
        const status = reviewUstrPeriod(review, Date.now());
        source.reviewIssue = status.issue || (status.days < 0 ? status.reminder : "");
      }
    }
    setFdaReview(fdaReview);
    await refreshCbpViews(data);
    renderSyncStatus(data);
    renderOfficialReview(review);
    if (data.staticMode && refresh && data.serverTime !== staticRuntime.activeVersion) {
      els.syncAutoStatus.textContent += " · 有新快照，请重新加载";
      els.syncRefreshAll.textContent = "加载新快照";
    } else if (data.staticMode) {
      staticRuntime.activeVersion = data.serverTime;
      els.syncRefreshAll.textContent = "重新加载已发布数据";
    }
  } catch (error) {
    setFdaReview(null);
    state.review = null;
    const source = state.syncSources?.find(s=>s.id==="section232");
    if (source?.audit) {
      source.audit = review232Transfers(source.audit,null);
      renderProductSources(state.selected);
    }
    renderOfficialReview(null);
    els.syncAutoStatus.textContent = "自动更新：读取失败";
    renderedCards = "";
    els.syncSourceList.innerHTML = `<div class="sync-empty">同步状态读取失败：${escapeHtml(error.message)}</div>`;
  }
  await refreshRuleEvidence();
}

async function refreshSyncSource(source) {
  if (shouldUseStaticApi()) return refreshData();
  const label = source === "all" ? "全部数据源" : source;
  els.syncAutoStatus.textContent = `自动更新：正在刷新 ${label}`;
  try {
    const data = await api(`/api/sync/refresh?source=${encodeURIComponent(source)}`, { method: "POST" });
    await refreshCbpViews(data);
    renderSyncStatus(data);
    if (source === "all" || source === "translations") {
      await loadDescriptionTranslations(true);
    }
    if (source === "all") {
      await loadStatus(true);
    }
  } catch (error) {
    els.syncAutoStatus.textContent = `自动更新：刷新失败`;
    els.syncSourceList.insertAdjacentHTML(
      "afterbegin",
      `<div class="sync-empty">刷新失败：${escapeHtml(error.message)}</div>`
    );
  }
}

let renderedCards = "";
function renderSyncStatus(data) {
  state.syncSources = data.sources || [];
  renderOriginEstimate();
  renderProductSources(state.selected);
  const sources = data.sources || [];
  const hts = sources.find(s => s.id === "htsStatus");
  const freshness = data.staticMode && hts ? htsFreshness(hts.state) : null;
  els.syncAutoStatus.dataset.freshness = freshness?.level || "";
  const counts = new Map();
  for (const source of sources) {
    const {issue, status} = sourceHealth(source);
    const group = status === "error" ? "更新异常" : status === "expired" ? "已截止" :
      status === "warning" ? (["检查超时","官方比对失败","沿用旧版","译文待补"].includes(issue) ? issue : "需核对") : "";
    if (group) counts.set(group, (counts.get(group) || 0) + 1);
  }
  const cbpAlerts=sources.find(s=>s.id==="adcvdOfficial")?.audit?.deposits?.cbp?.alerts?.length;
  if (cbpAlerts) counts.set("CBP 指令预警",cbpAlerts);
  const summary = Array.from(counts, ([key, count]) => count + " 项" + key).join(" · ");
  els.syncAutoStatus.textContent = data.staticMode
    ? `${freshness?.text || "HTS 待检查"} · ${sources.length} 个来源 · ${summary || "未发现告警"}`
    : data.autoSync
    ? `自动更新：已开启，服务器时间 ${formatTime(data.serverTime)}`
    : "自动更新：未开启";

  if (!sources.length) {
    renderedCards = "";
    els.syncSourceList.innerHTML = `<div class="sync-empty">暂无同步源。</div>`;
    return;
  }

  const archived = sources.filter(source => sourceHealth(source).status === "expired");
  const cards = sources.filter(source => !archived.includes(source)).map(renderSyncCard).join("") +
    (archived.length ? `<details class="source-archive"><summary>历史归档 · 已截止 ${archived.length} 项</summary>${archived.map(renderSyncCard).join("")}</details>` : "");
  // Keep expanded case lists and scroll positions during an unchanged status poll.
  if (cards !== renderedCards) {
    els.syncSourceList.innerHTML = cards;
    renderedCards = cards;
  }
}

function renderFlagSamples(key, check, issue) {
  const items = noticesFor(key);
  if (!items.length || !check) return "";
  const lines = items.map(n=>{
    const failed = Array.isArray(check.failedBulletins) && check.failedBulletins.includes(n.id);
    const result = failed ? "本次核查失败" : issue || n.statement ||
      check.samples.filter(s=>s.id===n.id).map(s=>
        `${formatStaticHtsDigits(s.code)} · ${s.flag} · 一致`).join(" / ");
    return `<p><a href="${escapeHtml(n.url)}" target="_blank" rel="noopener noreferrer">${n.date} · CBP ${n.id} ↗</a><br>${escapeHtml(result)}</p>`;
  });
  return `<details><summary>查看 CBP 公告核查记录（${items.length}）</summary>${lines.join("")}</details>`;
}

function renderOfficialReview(review) {
  if (!review?.checks) {
    els.syncAutoStatus.textContent += " · 301 / 232 官方核对记录暂不可用";
    els.reviewStatus.textContent = "官方来源比对记录暂不可用，请复核基础数据。";
    return;
  }
  const labels = { ustr301: "301 · 对华排除延期跟踪", section232: "232 · 第 99 章换号核查", section122: "Section 122 · 后续公告", adcvd: "AD/CVD", epaFlags: "EPA", fdaFlags: "FDA" };
  const rows = Object.entries(labels).map(([key, label]) => {
    const check = review.checks[key];
    const source = state.syncSources.find(s=>s.id===key);
    const issue = flagGroups[key] ? source?.reviewIssue ?? "源表状态待核" : "";
    const message = key==="section232" && source?.reviewIssue ? "换号比对数据已过期、缺失或版次不符。请查第 99 章原文，旧号税项暂不转用。" :
      issue ? issue + "。CustomsInfo 标记仅供参考，申报前核对 ACE。" :
      (check?.failedAt && check?.text ? "以下为上次成功记录。 " : "") + (check?.text || "尚无可用比对记录");
    const notices = (Array.isArray(check?.notices) ? check.notices : []).filter(n => n && /^https:\/\/www\.federalregister\.gov\/documents\//.test(n.url))
      .map(n => `<p><a href="${escapeHtml(n.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(n.date)} · ${escapeHtml(n.title)} ↗</a></p>`).join("");
    const url = key === "section232" ? notePdf(check?.release) : check?.url;
    const safe = /^https:\/\/(?:www\.(?:whitehouse|epa|fda|govinfo|federalregister)|access\.trade|hts\.usitc)\.gov\//.test(url || "");
    return `<div><strong>${label}</strong> · ${check?.failedAt ? "本次获取失败 · " : ""}${escapeHtml(formatTime(check?.checkedAt))}
      <p>${escapeHtml(message)} ${safe ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">官方来源 ↗</a>` : ""}</p>${notices}${renderFlagSamples(key,check,issue)}</div>`;
  });
  const {reminder,issue,stage} = reviewUstrPeriod(review,Date.now());
  const periods = Object.keys(ustrHeadings).map(code=>{
    const record = review.chapter99Periods?.[code];
    const dates = periodAgrees(review.chapter99Periods,code)
      ? record.from + " 至 " + record.through : "期限待核，暂停自动排除";
    return `<span><b>${code}</b> ${escapeHtml(dates)}</span>`;
  }).join("");
  const deadline = [!review.sharedIssue && reminder, issue, review.legacy301 && !issue && "旧版记录，已对照第 99 章原文"].filter(Boolean).join(" · ");
  if (deadline) els.syncAutoStatus.textContent += " · 301 排除 " + deadline;
  if (review.checks.section122?.notices?.length) els.syncAutoStatus.textContent += " · 122 新公告待核";
  const changes = (review.changes || []).slice(0, 5).map(change =>
    `<p>${escapeHtml(change.key)} · ${escapeHtml(formatTime(change.at))} · 新增 ${Number(change.added)}，移除 ${Number(change.removed)}。请复核税率或映射变化。</p>
    <details><summary>查看变更示例</summary>${(change.examples || []).map(item => `<p>${escapeHtml(item)}</p>`).join("")}</details>`);
  els.reviewStatus.innerHTML = `<h3>官方来源核对与变更提醒</h3>
    <div class="ustr-deadline" data-stage="${issue ? "review" : stage}">
      <strong>301 排除条款期间（美东） · ${escapeHtml(deadline || "尚在已核实期间")}</strong>
      ${periods}<small>商品另需满足原产地、产品范围和入境日期等条件。未核实的延期不计入估算。</small>
    </div>
    ${changes.join("")}<div class="review-grid">${rows.join("")}</div>`;
}

let caseRequest = 0;
// Always revalidate before showing company amounts. An unavailable status
// snapshot withholds only deposit amounts, without breaking the HTS lookup.
async function loadCbpStatus() {
  return fetchStaticFile("cbp-status.json",true).catch(()=>null);
}

function cbpTime(stamp) {
  return stamp ? String(stamp).slice(0,16).replace("T"," ")+" UTC" : "尚未核实";
}

// Recheck visible references on the existing sync poll. Do not re-run
// the calculator, discard manual values, or replace unrelated product details.
async function refreshCbpViews(data) {
  const source=data.sources?.find(s=>s.id==="adcvdOfficial");
  if (!source) return;
  const cbp=cbpSummary(await loadCbpStatus());
  const audit=source.audit || {}, current=audit.deposits?.cbp;
  const changed=current && (current.attemptedAt!==cbp.attemptedAt || current.passed!==cbp.passed);
  const deposits=changed ? {cbp} : {...audit.deposits,cbp};
  source.audit={...audit,deposits,summary:changed ? "CBP 核查状态已变化，请展开案件检索查看可用记录。" :
    audit.summary || "对华反倾销与反补贴案件"};
  const version=JSON.stringify(cbp);
  const previous=state.cbpVersion;
  state.cbpVersion=version;
  if (!previous || previous===version) return;
  if (els.casePanel.open) loadCasePanel();
  const row=state.selected;
  const panels=[...els.adMatches.querySelectorAll("[data-cbp-case]")];
  if (!row || !panels.length) return;
  const matches=await api("/api/adcvd?hts="+encodeURIComponent(row.htsno)).catch(()=>null);
  if (state.selected!==row || state.cbpVersion!==version) return;
  for (const panel of panels) {
    const id=panel.dataset.cbpCase;
    const review=matches?.value?.find(item=>item.deposit?.id===id)?.deposit;
    const alert=cbp.alerts.find(item=>item.id===id && item.blocked);
    const next=alert ? {id,paused:alert.reason,watch:alert} : review || {id,paused:"案件依据已变化或读取失败"};
    panel.innerHTML=renderDepositReview(next,"",true);
  }
}

async function loadCasePanel() {
  const seq = ++caseRequest;
  state.caseRows = null;
  els.caseResults.innerHTML = "";
  els.caseCount.textContent = "正在比对 ITA 案件、基础库与 HTS 索引…";
  try {
    const [local,ita,index,cbpStatus] = await Promise.all([
      loadStaticData("adcvd.json").catch(()=>null),loadStaticData("ita-cases.json").catch(()=>null),
      loadStaticData("hts-search-index.json"),loadCbpStatus()]);
    if (seq !== caseRequest) return;
    const availability=caseSources(local,ita);
    const official=availability.itaUnavailable ? {cases:[],withoutHts:[]} : ita;
    const rows=buildCaseIndex(availability.localUnavailable ? {entries:[]} : local,{...official,cbpStatus},index.value);
    const report=cbpSummary(cbpStatus);
    state.caseDate = String(official.checkedAt || local?.updatedAt || "未知").slice(0,10);
    state.caseNote = availability.warning + (official.discoveryError ? "联邦公报抓取失败，当前沿用旧记录。" : "");
    state.caseRows = rows;
    const reviewed = rows.filter(r=>tableFor(r.deposit));
    const named = reviewed.reduce((n,r)=>n+companyRows(r.deposit).length,0);
    const paused = rows.filter(r=>r.deposit?.paused).length;
    const stopped = rows.filter(r=>r.deposit?.stopped).length;
    state.depositCount = reviewed.length + " 案有保证金表，共 " + named + " 条企业或产销组合记录" +
      (paused ? "，另有 " + paused + " 案暂停展示比例" : "") +
      (stopped ? "，" + stopped + " 案停止暂停清算" : "") +
      "。CBP 指令 " + report.passed + "/" + report.total + " 通过，检查时间 " + cbpTime(report.attemptedAt) +
      (report.alerts.length ? "，" + report.alerts.length + " 案预警" : "");
    if (availability.itaUnavailable) state.depositCount = "当前无法核对企业保证金表";
    renderCasePanel();
  } catch {
    if (seq===caseRequest) els.caseCount.textContent = "案件索引读取失败，请收起后重新打开。";
  }
}

function cbpSearch() {
  return '<a target="_blank" rel="noopener noreferrer" href="https://trade.cbp.dhs.gov/ace/adcvd/adcvd-public/">查 CBP 指令 ↗</a>';
}

function canvasReference() {
  return '<a target="_blank" rel="noopener noreferrer" href="https://www.govinfo.gov/content/pkg/FR-2022-10-12/html/2022-22152.htm">2022-10-12 艺术画布反倾销续令 ↗</a>' +
    '按入境时有效的保证金率核查。该续令未列企业保证金率。';
}

function renderCasePanel() {
  if (!state.caseRows) return;
  const company = els.companySearch.value.trim();
  const matches=filterCaseIndex(state.caseRows,els.caseSearch.value,company);
  els.caseCount.textContent = state.caseNote + "快照 " + state.caseDate + " · " + matches.length + " / " +
    state.caseRows.length + " 个候选案号（含旧号线索）。" + state.depositCount +
    "。企业检索仅覆盖已整理的公告和指令，查不到不能认定免税。";
  const line=(label,codes,style="")=>codes.length ? '<p class="'+style+'">'+label+' · '+escapeHtml(codes.join("、"))+'</p>' : "";
  const link=(url,text)=>'<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(url)+'">'+escapeHtml(text)+' ↗</a>';
  const show = (r)=>'<article><h4>'+escapeHtml(r.id+" · "+(r.id[0]==="A"?"反倾销":"反补贴")+" · "+r.subject)+'</h4>'+
    (r.deposit ? renderDepositReview(r.deposit,company,false,els.caseSearch.value.trim()) : "")+
    '<p>'+link(r.official,"ITA 案件")+cbpSearch()+(r.scopeUrl?link(r.scopeUrl,r.stage+"原文"):"")+
    (r.reference?link(r.reference.url,r.reference.date+" 案号关联公告"):"")+'</p>'+
    (r.retained || r.missingPage ? '<p class="case-review">未取得最新案件页，请复核</p>' : "")+
    (r.noHts ? '<p>ITA 案件页未列税号</p>' : "")+
    line("ITA 现行十位号",r.exact)+line("ITA 八位子目",r.prefixes)+line("公告列名",r.supplement)+
    line("书面范围提及，须核对商品",r.scope)+line("排除条款待核",r.exclusions,"case-review")+
    line("按产品描述及换号表提示",r.hints,"case-review")+line("基础库税号及别名",r.refs.filter(n=>!r.retiredLocal.includes(n)))+
    line("基础库未匹配现行编码",r.retiredLocal,"case-review")+
    line("旧号、短码或格式待核，不直接计税",r.raw,"case-review")+
    (r.id==="A-570-899" ? '<p>'+canvasReference()+'</p>' : !r.deposit ? '<p>未收录企业保证金率，请查商务部及 CBP 指令。</p>' : "")+'</article>';
  els.caseResults.innerHTML = matches.map(show).join("") || (company
    ? "<p>没有匹配的列名记录。请核对英文名、案号和原产国，不能据此选用其他企业率。</p>"
    : "<p>未查到关联记录。请核对案号及商品范围。</p>");
  els.caseResults.scrollTop=0;
}

function caseLink(id) {
  if (!/^[AC]-570-\d{3}$/.test(id)) return escapeHtml(id);
  return `<a target="_blank" rel="noopener noreferrer" href="https://beta.trade.gov/adcvd?adcvdcase=${id}">${id} ↗</a>`;
}

function checkedLists(groups) {
  return groups === 13 ? "所核 13 组清单" : groups === 6 ? "所核六组清单" : "已核清单";
}

function mergedCoverage(refs) {
  if (!refs.length || !refs.every(Boolean)) return null;
  return {...refs[0], missing:[...new Map(refs.flatMap(r=>r.missing)
    .map(v=>[[v.note,v.number,v.page].join("/"),v])).values()]};
}

// Explain what to verify without deciding the product's metal content or end use.
function transferChecklist(code, coverage) {
  if (!coverage) return "第 99 章比对暂不可用，请核实与当前税表同版的清单。";
  const items = [...coverage.present,...coverage.missing];
  const prompts = [];
  if (items.some(i=>i.note==="33(g)" || i.note==="38(i)"))
    prompts.push("请提供适配车型和用途，区分乘用车、轻卡、中重型车辆及非车辆用途。");
  if (items.some(i=>i.note.startsWith("16(c)"))) {
    prompts.push("请提供材质证明和分项重量表。");
    if (["2026HTSRev24","2027HTSBasic"].includes(coverage.release)) {
      const note = code.startsWith("76") ? "第 76 章不适用金属重量低于 15% 的例外。" :
        coverage.present.some(i=>i.note==="16(c)(x)") ?
        "核对适用金属合计重量占比。低于 15% 时请查 9903.82.03，正好 15% 不适用该项。" : "";
      if (note) prompts.push(note+' <a href="'+escapeHtml(notePdf(coverage.release))+
        '#page=236" target="_blank" rel="noopener noreferrer">注 16(c) ↗</a>');
    }
  }
  return prompts.join("");
}

function renderNoteCoverage(coverage) {
  if (!coverage) return "";
  const url = notePdf(coverage.release);
  if (!url) return "";
  const links = items=>items.map(item=>
    `<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(url)}#page=${Number(item.page)}">${escapeHtml(noteLabels[item.note])} ${escapeHtml(item.number)}（${item.number.replaceAll(".","").length} 位）<span class="note-page">注 ${escapeHtml(item.note)} 第 ${Number(item.page)} 页 ↗</span></a>`
  ).join("、");
  const present = coverage.present.length
    ? `${coverage.level==="exact" ? "十位号列名" : "仅上级税目列名"} · ${links(coverage.present)}。需核实商品材质或用途。`
    : checkedLists(coverage.groups)+"未找到新号或其上级子目，不能据此认定豁免。";
  const missing = coverage.missing.length ? `<br>旧号另见${links(coverage.missing)}，新号适用范围待核。` : "";
  return `<br>${present}${missing}`;
}

function historyReferences(guide) {
  if (!guide) return "";
  const references = guide.disputed ? [["建议对照表",guide.url],["2022 基础版 CSV",guide.archive]] : guide.references || [];
  const links = references.map(([text,url])=>
    '<a href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(text)+' ↗</a>');
  const note = guide.caution || guide.note;
  if (note) links.push(escapeHtml(note));
  return links.length ? "<br>"+links.join(" · ") : "";
}

function legacyReviewStep(row) {
  if (row.independent) return "同案关联已核对，商品范围和企业保证金另核。";
  if (row.code.length<10) return "仅有 "+row.code.length+" 位历史编码，请查现行十位申报号。不能按前缀扩大案件范围。";
  if (row.transfer) return "逐个核对下列分支缺少的同案依据，不沿用旧号税率。";
  if (row.code==="2704000010" && row.cases.includes("A-570-862"))
    return '铸造焦案可核对 2704.00.0011。仅有该案的换号依据，其他焦炭仍需另查。 <a href="https://www.govinfo.gov/content/pkg/FR-2023-10-31/html/2023-23963.htm" target="_blank" rel="noopener noreferrer">联邦公报 ↗</a>';
  return "请补查 USITC 历史换号表。同案或相邻号只能提供检索线索。";
}

function legacyCaseLink(id) {
  return (id.startsWith("A-") ? "反倾销 " : id.startsWith("C-") ? "反补贴 " : "")+caseLink(id);
}

function renderReviewRow(r, noteTables) {
  const guide = r.cases ? splitGuide(r.code) : null;
  const step = r.cases && !guide?.caution ? "<br>"+legacyReviewStep(r) : "";
  const codes = values=>escapeHtml(values.join(" / "));
  const link = r.transfer && /^https:\/\/www\.usitc\.gov\//.test(r.transfer.url)
    ? `<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(guide?.url || r.transfer.url)}">USITC 换号 ↗</a>` +
      (r.successors ? "" : " → " + codes(r.transfer.current))
    : r.siblings?.length ? "同一子目还有 " + r.siblings.length + " 项，未确认对应关系" : "未核实后续编码";
  const archive = r.archive && /^https:\/\/www\.usitc\.gov\//.test(r.archive) ?
    `<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(r.archive)}">USITC 修订文本 ↗</a> ${escapeHtml(r.note)}` : "";
  const successors = (r.successors || []).map(s=>{
    if (r.cases) {
      const present = s.current.length ? "同案列明 "+s.current.map(legacyCaseLink).join(" / ") : "";
      const pending = s.missing.length ? "待核 "+s.missing.map(legacyCaseLink).join(" / ") : "";
      const option = guide?.options?.find(o=>o.code===s.code);
      return "<p>→ "+escapeHtml(s.code)+(option ? " · "+escapeHtml(option.label) : "")+
        "<br>"+[present,pending].filter(Boolean).join(" · ")+"</p>";
    }
    return `<p>→ ${escapeHtml(s.code)} · ${s.complete ? "独立列有 " + codes(s.current) :
      s.missing.length ? "仍需核对 " + codes(s.missing) : "第 99 章注释覆盖范围待核"}${renderNoteCoverage(compareNoteCoverage(noteTables, r.code, s.code))}</p>`;
  }).join("");
  const related = r.cases && r.successors ? "" : (r.cases || []).map(id=>{
    const item = r.currentByCase?.find(v=>v.id===id);
    const six = r.related?.find(v=>v.id===id);
    const text = item?.sameParent?.length ? "同八位 " + codes(item.sameParent) :
      six ? "同六位 " + codes(six.active) : item?.activeCount ? "另列 " + item.activeCount + " 个现行号" :
      item?.subheadings?.length ? "同案八位子目 " + codes(item.subheadings) : "需查书面范围";
    return `<p>${legacyCaseLink(id)}${item?.retained || six?.retained ? "（沿用旧记录）" : ""} · ${text}</p>`;
  }).join("");
  return `<p><b>${escapeHtml(r.code)}</b> · ${link}${archive ? " · " + archive : ""}${r.aliases?.length ? " · 可查别名 " + codes(r.aliases) : ""}${historyReferences(guide)}${step}</p>${successors}${related}`;
}

function renderAuditDetails(audit) {
  if (!audit) return "";
  const rows = audit.review || [];
  const sections = [];
  const group = (title, list, render) => {
    if (list.length) sections.push(`<details><summary>${escapeHtml(title)}（${list.length}）</summary>${list.map(render).join("")}</details>`);
  };
  group("源表版本与现行 HTS 核对",audit.flagLists || [],r=>{
    const age = Math.floor((Date.now()-Date.parse(r.date))/86400000);
    const elapsed = Number.isFinite(age) && age>=0 ? " · 距今 " + age + " 天" : " · 日期待核";
    return `<p><a href="${escapeHtml(listUrl(r.flag))}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.flag)} · CustomsInfo 源表 XLS ↗</a>
      <br>${escapeHtml(r.date)}${elapsed}<br>十位号 ${Number(r.exact)} · 八位提示 ${Number(r.broad)} · 未列 ${Number(r.missing)}</p>`;
  });
  if (audit.pending232?.length) {
    const levels = {exact:"十位号列名",parent:"仅上级税目列名",unlisted:checkedLists(audit.noteTables?.groups)+"未列",unavailable:"比对不可用"};
    const counts = Object.entries(levels).map(([level,label])=>{
      const n = audit.pending232.filter(item=>item.level===level).length;
      return n ? label+" "+n+" 个" : "";
    }).filter(Boolean).join(" · ");
    sections.push("<p>232 换号待核 · "+new Set(audit.pending232.flatMap(s=>s.previous)).size+
      " 个旧号，涉及 "+audit.pending232.length+" 个不同的现行号。旧号税项未自动转用。<br>"+counts+"</p>");
    group("按现行税号查看清单差异",audit.pending232,item=>{
      const guides = item.previous.map(splitGuide).filter(Boolean);
      const pages = [...new Map(guides.map(g=>[g.url,g])).values()].map(g=>
        `<a href="${escapeHtml(g.url)}" target="_blank" rel="noopener noreferrer">换号表第 ${Number(g.page)} 页 ↗</a>`);
      const refs = item.previous.map(old=>compareNoteCoverage(audit.noteTables,old,item.code));
      // A current number can come from several old numbers. Show every
      // distinct predecessor citation, but the current citations only once.
      const coverage = mergedCoverage(refs);
      const details = renderNoteCoverage(coverage)+"<br>"+transferChecklist(item.code, coverage);
      return '<p class="transfer-review"><b>'+escapeHtml(formatStaticHtsDigits(item.code))+"</b> · "+
        pages.join("、")+"<br>旧号 "+escapeHtml(item.previous.join(" / "))+details+"</p>";
    });
  }
  if (audit.categories?.length) {
    if (audit.itaIndex) {
      const idx = audit.itaIndex;
      sections.push("<p>ITA 案件索引 · "+escapeHtml(String(idx.checkedAt || "").slice(0,10))+
        "（UTC）<br>十位号关联 "+Number(idx.links)+" 条 · 八位子目线索 "+Number(idx.prefixLinks)+
        " 条 · 书面范围及排除条款 "+Number(idx.scopeLinks)+" 条。不同来源可重叠。</p>");
      sections.push("<p>基础表未匹配 "+rows.length+" 个旧号，后续号均有同案依据 "+Number(audit.independent)+
        " 个，待核 "+pendingCodes(audit).length+" 个。仅核对编码关联，商品范围及保证金另核。</p>");
    }
    if (audit.routes) {
      sections.push("<p>有换号路径 "+Number(audit.routes.total)+" 个。下列待核项按证据分组，每个旧号只列一次。案号未独立列出不代表豁免。</p>");
      group("有换号路径，部分同案记录待核",rows.filter(r=>r.transfer && !r.independent && r.successors.some(s=>s.current.length)),renderReviewRow);
      group("有换号路径，后续号未核实同案记录",rows.filter(r=>r.transfer && !r.independent && !r.successors.some(s=>s.current.length)),renderReviewRow);
      const unresolved = rows.filter(r=>!r.transfer);
      for (const length of [10,8,6]) {
        group("尚无完整换号路径 · "+length+" 位旧号",unresolved.filter(r=>r.code.length===length),
          r=>"<p>"+escapeHtml(r.category)+"</p>"+renderReviewRow(r));
      }
      group("后续号均有同案依据",rows.filter(r=>r.independent),renderReviewRow);
    } else {
      sections.push("<span>按线索分组。关联案号仅供核查，不能据此扩大征税范围。</span>");
      for (const {label} of audit.categories) group(label, rows.filter(r=>r.category===label), renderReviewRow);
    }
  } else {
    group("查看待核编码",rows.filter(r=>!r.independent),r=>renderReviewRow(r,audit.noteTables));
    group("后续号已独立列明",rows.filter(r=>r.independent),renderReviewRow);
  }
  const other = [...pendingCodes(audit).filter(c=>!rows.some(r=>r.code===c)), ...(audit.differences || [])];
  group("查看待核编码",other,code=>`<p>${escapeHtml(code)}</p>`);
  for (const [type,label] of [["exclusion","书面范围 · 排除条款待核"],["review","书面范围变化 · 暂停引用"],
      ["historical","书面范围 · 非现行税号"],["scope","书面范围 · 现行税号线索"]]) {
    group(label,(audit.scopeRows || []).filter(x=>x.type===type),r=>
      `<p>${caseLink(r.id)} · ${escapeHtml(formatStaticHtsDigits(r.code))}${r.retained ? " · 沿用旧记录" : ""}</p>`);
  }
  const cbp=audit.deposits?.cbp;
  if (cbp) {
    const issue=cbp.alerts.length>0;
    sections.push('<div class="cbp-health'+(issue ? ' cbp-warning' : '')+'"><b>CBP 公开指令　'+
      cbp.passed+'/'+cbp.total+' 通过</b><br>检查时间 '+escapeHtml(cbpTime(cbp.attemptedAt))+
      (issue ? '<br>预警 '+cbp.alerts.length+' 案，暂停展示比例 '+cbp.blocked+' 案' : '')+
      '<br>每天计划核查两次，保证金率须人工确认。'+cbpSearch()+'</div>');
    group("CBP 指令预警",cbp.alerts,r=>
      '<p>'+caseLink(r.id)+' · 消息 '+escapeHtml(r.message)+' · '+escapeHtml(r.reason)+
      '<br>上次通过 '+escapeHtml(cbpTime(r.verifiedAt))+'　'+cbpSearch()+'</p>');
  }
  group("CBP 指令 · 停止暂停清算",audit.deposits?.stopped || [],r=>
    '<p>' + caseLink(r.id) + ' · CBP ' + escapeHtml(r.message) + ' · ' + escapeHtml(r.reason) + '　' + cbpSearch() + '</p>');
  group("企业保证金公告 · 执行依据待核",audit.deposits?.pending || [],r=>
    '<p>' + caseLink(r.id) + ' · ' + escapeHtml(r.reason) + '　' + cbpSearch() + '</p>');
  group("企业保证金公告 · 暂停引用",(audit.deposits?.paused || []).filter(r=>!cbp?.alerts.some(a=>a.id===r.id && a.blocked)),r=>
    '<p>' + caseLink(r.id) + ' · ' + escapeHtml(r.reason) + '　' + cbpSearch() + '</p>');
  group("历史案件 · 不用于税号匹配",(audit.withoutHts || []).filter(r=>r.disposition),r=>{
    const d = r.disposition;
    const link = /^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-\d{4}-\d{2}-\d{2}\/html\/\d{4}-\d+\.htm$/.test(d.url)
      ? `<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(d.url)}">${escapeHtml(d.date)} 公告 ↗</a>` : "";
    return `<p>${caseLink(r.id)} · ${escapeHtml(d.title)} · ${link}</p>`;
  });
  group("ITA 未列税号 · 公报核查",(audit.withoutHts || []).filter(r=>!r.disposition),r=>{
    const n = r.notice;
    const notice = n && /^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-\d{4}-\d{2}-\d{2}\/html\/\d{4}-\d+\.htm$/.test(n.url)
      ? `<a target="_blank" rel="noopener noreferrer" href="${escapeHtml(n.url)}">${escapeHtml(n.date)} · ${escapeHtml(n.stage)} ↗</a>
        <br>${escapeHtml(n.codes.join(" / "))}${n.unresolved?.length ? "<br>存疑或失配，未用于匹配 " + escapeHtml(n.unresolved.join(" / ")) : ""}`
      : /^https:\/\/www\.federalregister\.gov\/documents\//.test(r.pendingUrl || "") ?
        `尚无已核实的公报税号 · <a href="${escapeHtml(r.pendingUrl)}" target="_blank" rel="noopener noreferrer">查看候选公告 ↗</a>` :
        "尚无已核实的公报税号";
    return `<p>${caseLink(r.id)} · ${escapeHtml(n?.productZh || r.product)}${r.retained ? "（沿用旧记录）" : ""}<br>${notice}</p>`;
  });
  group("仅六位或格式待核 · 未用于匹配",audit.skipped || [],r=>
    `<p>${caseLink(r.id)} · ${Number(r.count)} 项<br>${escapeHtml(r.values.join(" / ") || "待重新解析")}</p>`);
  group("历史附件差异 · 按现行十位号比较", audit.comparison || [], r=>
    `<p>${escapeHtml(r.side)} · ${escapeHtml(r.prefix)} · ${r.total ? "另一表覆盖 " + Number(r.matched) + "/" + Number(r.total) : "无现行十位号"}${r.conditional ? " · 其中 " + Number(r.conditional) + " 项另有条件" : ""}</p>`);
  group("查看公告与核对结果",(audit.notices || []).filter(n=>/^https:\/\/www\.federalregister\.gov\//.test(n.url)), n=>
    `<p>${escapeHtml(n.date)} · <a target="_blank" rel="noopener noreferrer" href="${escapeHtml(n.url)}">${escapeHtml(n.title)} ↗</a><br>${escapeHtml(n.review || "待核对")}</p>`);
  return sections.join("");
}

function renderSyncCard(source) {
  const stateInfo = source.state || {};
  const detail = stateInfo.detail || {};
  const { status, notes, version, label, issue } = sourceHealth(source);
  const statusText = issue || {
    ok: "检查通过",
    expired: "已截止",
    warning: "待复核",
    running: "同步中",
    error: "异常",
    pending: "等待"
  }[status] || status;
  const link = detail.url || detail.sourceUrl || source.url;
  const count = detail.count != null ? `记录数：${detail.count}` : "";
  const ruleStats = detail.activeRules != null
    ? `有效规则：${detail.activeRules} / 已到期：${detail.expiredRules || 0}${detail.expiredRule ? `（${detail.expiredRule}）` : ""} / 特定商品：${detail.particularArticles || 0}`
    : "";
  const anomalyText = detail.anomalyCount
    ? `异常：${detail.anomalyCount}${Array.isArray(detail.anomalySamples) && detail.anomalySamples.length ? ` / ${detail.anomalySamples.join("；")}` : ""}`
    : "";
  const translationText = source.id === "translations" ? renderTranslationSyncSummary(detail) : "";
  const audit = source.audit;
  const warningText = source.id === "adcvdOfficial" ? "公告阶段仅对应所引文件，未自动计入保证金" : "";
  const extra = anomalyText || translationText || ruleStats || detail.release || warningText || detail.title || detail.effectiveNote || detail.mode || "";

  return `
    <article class="sync-source-card">
      <header>
        <div>
          <h3>${escapeHtml(source.name)}</h3>
          <p>${escapeHtml(source.description || source.sourceName || "")}</p>
        </div>
        <span class="sync-status-pill ${escapeHtml(status)}">${escapeHtml(statusText)}</span>
      </header>
      <div class="sync-meta">
        <span>来源：${escapeHtml(source.sourceName || "--")}</span>
        ${audit ? `<span class="audit-note">${escapeHtml(audit.summary)}</span>` : ""}
        ${renderAuditDetails(audit)}
        ${audit?.excluded?.length ? `<details><summary>查看注释 20(g) 例外</summary>${escapeHtml(audit.excluded.join(" · "))}</details>` : ""}
        <span>${source.id === "htsStatus" ? "上次全量获取" : "上次成功获取"}：${escapeHtml(formatTime(stateInfo.lastSyncAt))}</span>
        ${source.id === "htsStatus" && stateInfo.status === "ok" && detail.checkMode === "unchanged" ?
          "<span>已比对版本、章节目录、第 99 章及 301 映射，未发现变化。每天计划更新两次。</span>" : ""}
        <span>上次检查：${escapeHtml(formatTime(stateInfo.lastCheckedAt || stateInfo.lastSyncAt || detail.fetchedAt))}</span>
        ${version ? `<span>${label}：${escapeHtml(version)}</span>` : ""}
        ${notes ? `<span class="sync-warning">${escapeHtml(notes)}</span>` : ""}
        <span>预计检查：${escapeHtml(formatTime(stateInfo.nextSyncAt))}</span>
        <span>${escapeHtml([count, extra].filter(Boolean).join(" / ") || stateInfo.message || "--")}</span>
        ${source.id === "translations" && window.location.hostname.endsWith(".github.io")
          ? '<a href="./data/description-review.json" download>下载待复核词条（JSON）</a>' : ""}
        ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noreferrer">打开来源链接</a>` : ""}
        ${detail.pdfUrl ? `<a href="${escapeHtml(detail.pdfUrl)}" target="_blank" rel="noreferrer">打开CBP HTS排除清单</a>` : ""}
      </div>
      <div class="sync-card-actions">
        <small>计划周期 ${source.intervalMinutes && source.intervalMinutes % 60 === 0 ? escapeHtml(String(source.intervalMinutes / 60)) + " 小时" : escapeHtml(String(source.intervalMinutes || "--")) + " 分钟"}</small>
        ${shouldUseStaticApi() ? "<small>静态数据</small>" : `<button class="secondary-button" type="button" data-sync-source="${escapeHtml(source.id)}">刷新</button>`}
      </div>
    </article>
  `;
}

function renderTranslationSyncSummary(detail) {
  if (detail.pendingDescriptions == null && detail.pendingCalibration == null) {
    return "";
  }
  const total = numberOrZero(detail.totalDescriptions);
  const missing = numberOrZero(detail.pendingDescriptions);
  const drafts = Math.max(0, numberOrZero(detail.pendingCalibration) - missing);
  const batch = detail.lastTranslationAt
    ? `最近一批（${formatTime(detail.lastTranslationAt)}）新增 ${numberOrZero(detail.newTranslationsThisRun)}，校准 ${numberOrZero(detail.newCalibrationsThisRun)}，未通过 ${numberOrZero(detail.rejectedThisRun)}，延期 ${numberOrZero(detail.deferredThisRun)}`
    : "";
  return [
    total ? `中文已覆盖 ${total - missing}/${total} 个词条` : "",
    detail.totalRows ? `覆盖 ${detail.coveredRows}/${detail.totalRows} 行` : "",
    `缺中文 ${missing}，已有中文待复核 ${drafts}`,
    batch
  ].filter(Boolean).join(" / ");
}

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

async function loadChapters() {
  const data = await api("/api/chapters");
  state.chapters = data.chapters || [];
  els.chapterSelect.innerHTML = state.chapters
    .map(([code, titleEn, titleZh]) => {
      const title = getChapterTitle(code, titleEn, titleZh);
      return `<option value="${code}">${code} - ${escapeHtml(title.titleZh)} / ${escapeHtml(title.titleEn)}</option>`;
    })
    .join("");
  els.chapterSelect.value = state.lastChapter;
}

function getSearchHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(searchHistoryStorageKey) || "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set();
    return parsed
      .map((item) => String(item || "").trim())
      .filter((item) => {
        const key = item.toLowerCase();
        if (!item || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      })
      .slice(0, searchHistoryLimit);
  } catch {
    return [];
  }
}

function setSearchHistory(history) {
  try {
    localStorage.setItem(searchHistoryStorageKey, JSON.stringify(history.slice(0, searchHistoryLimit)));
  } catch {
    // localStorage can be unavailable in private or restricted browsing modes.
  }
}

function saveSearchHistory(query) {
  const cleaned = String(query || "").trim();
  if (!cleaned) {
    return;
  }
  const next = [
    cleaned,
    ...getSearchHistory().filter((item) => item.toLowerCase() !== cleaned.toLowerCase())
  ].slice(0, searchHistoryLimit);
  setSearchHistory(next);
}

function removeSearchHistory(query) {
  const cleaned = String(query || "").trim();
  const next = getSearchHistory().filter((item) => item !== cleaned);
  setSearchHistory(next);
  renderSearchHistory();
}

function renderSearchHistory() {
  const history = getSearchHistory();
  els.quickQueries.classList.toggle("hidden", history.length === 0);
  els.quickQueries.innerHTML = history
    .map((query) => `
      <span class="quick-query-item">
        <button class="quick-query-button" type="button" data-history-query="${escapeHtml(query)}">${escapeHtml(query)}</button>
        <button class="quick-query-delete" type="button" data-history-delete="${escapeHtml(query)}" aria-label="删除 ${escapeHtml(query)}">&times;</button>
      </span>
    `)
    .join("");
}

function renderLegacyLookup() {
  const hit = state.legacyLookup;
  if (!hit) return;
  const note = state.origin==="CN" ? "中国原产历史案号 "+hit.cases.map(legacyCaseLink).join("、")+
    "。请查案件书面范围，不能据此认定征税或豁免。<br>"+legacyReviewStep(hit) :
    "原记录来自中国双反基础库，不能用于当前原产国。";
  els.searchGuide.classList.remove("hidden");
  els.searchGuide.innerHTML = '<p class="transfer-intro"><strong>历史编码 '+escapeHtml(hit.code)+
    ' · 尚未核实后续税号</strong><br>'+note+'</p>';
}

function renderSplitGuide(guide, options) {
  els.searchGuide.classList.remove("hidden");
  const intro = '<p class="transfer-intro"><strong>旧号 ' + escapeHtml(formatStaticHtsDigits(guide.previous));
  if (guide.disputed) {
    els.searchGuide.innerHTML = intro+" · 对照资料有差异</strong>"+historyReferences(guide)+"</p>";
    return;
  }
  els.searchGuide.innerHTML = intro + ' 自 ' + escapeHtml(guide.effective) + ' 起换号</strong> · <a target="_blank" rel="noopener noreferrer" href="' +
    escapeHtml(guide.url) + '">' + (guide.url.includes("/701_731/") ? "USITC 报告第 " : "USITC 换号表第 ") + guide.page + ' 页 ↗</a>'+historyReferences(guide)+'<br>' +
    '请按材质、用途和归类选择现行号。旧号的税项和监管条件不自动转用。' +
    (options.length < guide.options.length ? ' 部分后续号未见于当前税表，请核对最新版本。' : '') + '</p>' +
    options.map(({code,label})=>'<button type="button" class="transfer-option" data-successor="' +
      code+'"><strong>'+escapeHtml(formatStaticHtsDigits(code))+' →</strong>'+escapeHtml(label)+'</button>').join("");
}

async function search(query, force = false, reveal = true) {
  const request = ++state.searchRequest;
  if (!query || ([...query].length < 2 && !/[\u3400-\u9fff]/.test(query))) {
    setLoading(false);
    showSearchPrompt("请输入至少 2 个字符，或输入中文品名 / HTS CODE。");
    return;
  }

  state.dataKind = "search";
  setMode("search");
  state.lastQuery = query;
  state.legacyLookup = null;
  els.queryInput.value = query;
  setLoading(true);
  try {
    const data = await api(`/api/search?q=${encodeURIComponent(query)}${force ? "&refresh=1" : ""}`);
    if (request !== state.searchRequest) return;
    const split = splitGuide(query);
    const digits = query.replace(/[.\s]/g,"");
    if (!split && /^\d{6}(?:\d{2}){0,2}$/.test(digits) &&
        !(data.value || []).some(row=>normalizeStaticHtsDigits(row.htsno).startsWith(digits))) {
      const audit = state.syncSources?.find(s=>s.id==="adcvdLocal")?.audit ||
        (await loadStaticData("manifest.json").catch(()=>null))?.integrity?.adcvdLocal;
      if (request !== state.searchRequest) return;
      const prior = audit?.review?.find(r=>r.code===digits && !r.transfer && r.cases?.length);
      if (prior) {
        showSearchPrompt("请先核实当前归类。历史编码不带入税费试算。");
        state.legacyLookup = prior;
        els.resultTitle.textContent = "历史税号查询";
        renderLegacyLookup();
        saveSearchHistory(query);
        renderSearchHistory();
        return;
      }
    }
    if (split && !(data.value || []).some(row=>normalizeStaticHtsDigits(row.htsno)===split.previous)) {
      const checks = await Promise.all(split.options.map(async option=>{
        const result = await api("/api/search?q="+option.code);
        return result.value?.some(row=>normalizeStaticHtsDigits(row.htsno)===option.code);
      }));
      if (request !== state.searchRequest) return;
      const options = split.options.filter((_,i)=>checks[i]);
      showSearchPrompt("请选择上方后续税号后查看税率和监管条件。");
      els.resultTitle.textContent = "历史税号查询";
      els.emptyState.classList.toggle("hidden", options.length>0);
      if (!options.length) els.emptyState.textContent = split.disputed ? "换号关系待核，暂不试算。" : "未找到现行后续号，请查阅 USITC 换号表。";
      renderSplitGuide(split,options);
      saveSearchHistory(query);
      renderSearchHistory();
      return;
    }
    const rows = hydrateDescriptionTranslations(await attachClassificationPaths(data.value || [], force));
    if (request !== state.searchRequest) return;
    state.rows = rows;
    els.emptyState.textContent = "没有符合条件的结果。";
    state.visibleRows = state.rows;
    state.dataKind = "search";
    saveSearchHistory(query);
    renderSearchHistory();
    const matchSummary = data.matchSummary;
    const summaryText = matchSummary && (matchSummary.highRelevance || matchSummary.relatedCandidates)
      ? `（精准 ${matchSummary.exactMatches || 0}，高相关 ${Math.max(0, matchSummary.highRelevance - (matchSummary.exactMatches || 0))}，关联候选 ${matchSummary.relatedCandidates}）`
      : "";
    els.resultTitle.textContent = data.translated
      ? `查询结果：${data.originalQuery} → ${data.query}${summaryText}`
      : `查询结果：${query}${summaryText}`;
    renderSearchGuide(data.hints || []);
    renderRows(state.visibleRows);
    selectFirstSelectable();
    const exact = query.replace(/[.\s]/g,"");
    if (reveal && /^\d{10}$/.test(exact) && exact===normalizeStaticHtsDigits(state.selected?.htsno))
      revealMobileDetail();
  } catch (error) {
    if (request === state.searchRequest) showMessage(error.message);
  } finally {
    if (request === state.searchRequest) setLoading(false);
  }
}

async function loadChapter(chapter, force = false) {
  const request = ++state.searchRequest;
  state.lastChapter = chapter;
  els.chapterSelect.value = chapter;
  state.dataKind = "chapter";
  setMode("chapter");
  setLoading(true);
  try {
    const data = await api(`/api/chapter?chapter=${encodeURIComponent(chapter)}${force ? "&refresh=1" : ""}`);
    if (request !== state.searchRequest) return;
    state.rows = buildStaticSearchCandidates(data.value || []).map((candidate) => candidate.row);
    state.visibleRows = state.rows;
    state.dataKind = "chapter";
    const chapterEntry = state.chapters.find(([code]) => code === chapter) || [];
    const title = getChapterTitle(chapter, chapterEntry[1], chapterEntry[2]);
    els.resultTitle.textContent = `${chapter} - ${title.titleZh} / ${title.titleEn}`;
    renderSearchGuide([]);
    els.chapterFilter.value = "";
    renderRows(state.visibleRows);
    selectFirstSelectable();
  } catch (error) {
    if (request === state.searchRequest) showMessage(error.message);
  } finally {
    if (request === state.searchRequest) setLoading(false);
  }
}

async function refreshData() {
  setLoading(true);
  try {
    await api("/api/refresh", { method: "POST" });
    if (els.casePanel.open) loadCasePanel();
    await loadPolicyRules(true);
    await loadUstrExclusionRows(true);
    await loadForcedLaborExemptions(true);
    await loadEpaFlags(true);
    await loadFdaFlags(true);
    await loadSection122Exclusions(true);
    await loadDescriptionTranslations(true);
    await loadStatus(true);
    await loadChapters();
    await loadSyncStatus();
    if (state.mode === "chapter") {
      await loadChapter(state.lastChapter, true);
    } else {
      if (state.lastQuery) await search(state.lastQuery, true, false);
    }
  } catch (error) {
    showMessage(error.message);
  } finally {
    setLoading(false);
  }
}

function filterChapterRows() {
  const term = els.chapterFilter.value.trim().toLowerCase();
  state.visibleRows = term
    ? state.rows.filter((row) =>
        `${row.htsno} ${row.description} ${row.descriptionZh || ""} ${(row.additionalDutyCodes || []).join(" ")}`
          .toLowerCase()
          .includes(term)
      )
    : state.rows;
  renderRows(state.visibleRows);
  selectFirstSelectable();
}

function renderRows(rows) {
  els.resultCount.textContent = `${rows.length} 条`;
  els.emptyState.classList.toggle("hidden", rows.length > 0);
  els.resultsBody.innerHTML = rows
    .map((row, index) => {
      const hasCode = Boolean(row.htsno);
      const selected = state.selected && rowKey(row) === rowKey(state.selected) ? " selected" : "";
      return `
        <tr class="${selected}" data-index="${index}" ${hasCode ? "tabindex=\"0\"" : ""}>
          <td class="code-cell">${hasCode ? escapeHtml(row.htsno) : ""}</td>
          <td class="description-cell indent-${Math.min(row.indent || 0, 5)}">
            ${renderRowDescription(row)}
            <span class="en-line" lang="en">${escapeHtml(englishDescription(row) || "--")}</span>
            ${renderSearchMatchMeta(row.searchMatch)}
          </td>
          <td class="rate-cell">${renderGeneralRateCell(row)}</td>
          <td class="rate-cell additional-cell">${renderAdditionalCodes(row)}</td>
          <td class="rate-cell">${escapeHtml(formatRateDisplay(row.special))}</td>
          <td class="rate-cell">${escapeHtml(formatRateDisplay(row.other))}</td>
        </tr>
      `;
    })
    .join("");

  els.resultsBody.querySelectorAll("tr").forEach((tr) => {
    const choose = () => {
      const index = Number(tr.dataset.index);
      if (!state.visibleRows[index]?.htsno) return;
      selectRow(index);
      revealMobileDetail();
    };
    tr.addEventListener("click", choose);
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        choose();
      }
    });
  });
}

function renderSearchGuide(hints) {
  state.legacyLookup = null;
  const items = [...new Set((hints || []).map((item) => String(item || "").trim()).filter(Boolean))];
  if (!items.length) {
    els.searchGuide.classList.add("hidden");
    els.searchGuide.innerHTML = "";
    return;
  }

  els.searchGuide.classList.remove("hidden");
  els.searchGuide.innerHTML = `
    <span>检索提示</span>
    ${items.map((item) => `<b>${escapeHtml(item)}</b>`).join("")}
  `;
}

function renderAdditionalCodes(row) {
  if (state.origin !== "CN") return "按原产国另核";
  const section232Matches = getSection232WoodProductMatches(row);
  const rules = applyChapter99ExclusionRules(mergeAdditionalDutyRules([
    ...buildAdditionalDutyRules(row, {
      section232Matches,
      appliedChapter99Rules: section232Matches.filter((match) => match.autoApply !== false && isSection232Code(match.code))
    }),
    ...section232Matches.map((match) => createSection232Rule(match))
  ]), state.ustrExclusionRows, row, getUstrExclusionContext(row));
  if (rules.length) {
    return rules
      .slice(0, 3)
      .map((rule) => {
        if (rule.exclusionApplies) {
          const parsed = parseAdditionalPercent(state.ustrExclusionRows.get(rule.code)?.general || "");
          const rate = parsed.auto ? ` ${formatRateNumber(parsed.rate)}%` : "";
          return `<span class="code-tag">${escapeHtml(rule.shortLabel)} ${escapeHtml(rule.code)}${rate} 已排除 · 不计入</span>`;
        }
        if (rule.exempt) {
          const rate = rule.rate == null ? "" : ` ${formatRateNumber(rule.rate)}%`;
          return `<span class="code-tag">${escapeHtml(rule.shortLabel)} ${escapeHtml(rule.code || "")}${escapeHtml(rate)} 已豁免</span>`;
        }
        const loadedRate = state.ustrExclusionRows.has(rule.code)
          ? parseAdditionalPercent(state.ustrExclusionRows.get(rule.code)?.general || "") : null;
        const rate = rule.exemptionStatus === "多选1" ? "多选1" : rule.rate != null
          ? `+${rule.rate}%` : loadedRate?.auto ? `+${formatRateNumber(loadedRate.rate)}%` : "需判断";
        return `<span class="code-tag" title="${escapeHtml(rule.summaryZh || "")}">${escapeHtml(rule.shortLabel)} ${escapeHtml(rule.code || "")} ${escapeHtml(rate)}${rule.ustrReview ? "（"+escapeHtml(rule.exemptionStatus)+"）" : rule.ustrProductCondition?.available ? "（条件豁免待确认）" : ""}</span>`;
      })
      .join("");
  }
  return escapeHtml(row.additionalDuties || "");
}

function buildAdditionalDutyRules(row, context = {}) {
  const appliedChapter99Rules = getAppliedChapter99Rules(row, context);
  const sourceCodes = normalizeRuntimeAdditionalDutyCodes(row, [
    ...(row.additionalDutyCodes || []),
    ...getDefaultAdditionalDutyCodes(context)
  ]);
  return sourceCodes.map((code) => {
    if (isSection232Code(code)) {
      return createSection232Rule({
        code,
        htsMatch: "官方脚注",
        context: "USITC 商品脚注",
        autoApply: true,
        source: "USITC"
      });
    }
    const policyRule = getPolicyRuleByCode(code);
    const catalog = policyRuleToDutyCatalog(policyRule) || dutyRuleCatalog[code] || inferDutyRuleByCode(code);
    const policyInactive = getPolicyInactiveMeta(policyRule, context);
    const forcedLaborExemption = code === "9903.05.31" && !policyInactive
      ? matchForcedLaborExemptions(row.htsno, state.forcedLaborExemptions || {}, {
          referenceDate: getPolicyReferenceDate(context),
          appliedChapter99Rules
        })
      : null;
    const exactForcedLaborExemption = forcedLaborExemption?.exact || null;
    const isVehicleRemedyChoice = code === "9903.05.31" && Boolean(context.vehicleDutyChoice);
    const vehicleChoiceSelected = context.vehicleDutyChoice === NON_VEHICLE_DUTY_CHOICE;
    const temporary122Choice = code === "9903.03.01" && !policyInactive ? getTemporary122Choice(row, context) : null;
    const temporary122Exemption = code === "9903.03.01" && !temporary122Choice && !policyInactive
      ? getTemporary122Exemption(row, context)
      : null;
    return {
      code,
      group: catalog.group || catalog.shortLabel || "CH99",
      label: catalog.label || "Chapter 99 附加税",
      shortLabel: catalog.shortLabel || "CH99",
      rate: catalog.rate ?? null,
      autoApply: policyInactive || exactForcedLaborExemption || temporary122Choice || temporary122Exemption
        ? false
        : catalog.autoApply !== false && (!isVehicleRemedyChoice || vehicleChoiceSelected),
      choiceGroup: isVehicleRemedyChoice ? VEHICLE_REMEDY_CHOICE_GROUP : "",
      choiceValue: isVehicleRemedyChoice ? NON_VEHICLE_DUTY_CHOICE : "",
      choiceSelected: isVehicleRemedyChoice ? vehicleChoiceSelected : false,
      choiceRank: isVehicleRemedyChoice ? 1 : 0,
      summaryZh: policyInactive?.summaryZh || exactForcedLaborExemption?.summaryZh || temporary122Choice?.summaryZh || temporary122Exemption?.summaryZh || catalog.summaryZh,
      exemptionStatus: policyInactive?.exemptionStatus || (exactForcedLaborExemption ? "自动豁免" : "") || temporary122Choice?.exemptionStatus || (temporary122Exemption ? "不计入" : catalog.exemptionStatus || "需确认"),
      note: policyInactive?.note || (exactForcedLaborExemption
        ? `${exactForcedLaborExemption.titleZh}；截止日：${exactForcedLaborExemption.expiryLabel}。`
        : "") || temporary122Choice?.note || temporary122Exemption?.note || catalog.note || "来自 USITC 脚注或常见附加税规则，需复核适用条件。",
      exempt: Boolean(exactForcedLaborExemption || temporary122Exemption),
      exemptionCode: exactForcedLaborExemption?.code || temporary122Exemption?.code || "",
      exemptionMatchedHts: exactForcedLaborExemption?.matchedHts || "",
      exemptionSourceUrl: exactForcedLaborExemption?.sourceUrl || "",
      possibleExemptions: forcedLaborExemption?.possible || []
    };
  });
}

function getAppliedChapter99Rules(row, context = {}) {
  return mergeSection232Matches([
    ...getSection232WoodProductMatches(row),
    ...(Array.isArray(context.section232Matches) ? context.section232Matches : []),
    ...(Array.isArray(context.appliedChapter99Rules) ? context.appliedChapter99Rules : [])
  ]).filter((match) => match.autoApply !== false && isSection232Code(match.code));
}

function renderSearchMatchMeta(match) {
  if (!match?.reasons?.length) {
    return "";
  }
  const tierLabel = match.tier === "exact"
    ? "精准匹配"
    : match.tier === "related"
      ? "关联候选"
      : "高相关";
  return `
    <div class="search-match-meta" aria-label="检索匹配依据">
      <span class="match-tier ${match.tier === "related" ? "related" : match.tier === "exact" ? "exact" : "direct"}">${tierLabel}</span>
      ${match.reasons.slice(0, 3).map((reason) => `<span>${escapeHtml(reason)}</span>`).join("")}
    </div>
  `;
}

function getDefaultAdditionalDutyCodes(context = {}) {
  const referenceDate = getPolicyReferenceDate(context);
  return getPolicyRules()
    .filter((rule) => rule.defaultApply !== false && rule.autoApply !== false)
    .filter((rule) => isPolicyActive(rule, referenceDate))
    .filter((rule) => matchesDefaultOriginCountry(rule))
    .map((rule) => rule.code)
    .filter(Boolean);
}

function getPolicyRules() {
  return (state.policyRules?.rules?.length ? state.policyRules.rules : fallbackPolicyRules.rules) || [];
}

function getPolicyRuleByCode(code) {
  return getPolicyRules().find((rule) => rule.code === code) || null;
}

function getSupplementalChapter99Rows(policyRules = state.policyRules || fallbackPolicyRules) {
  const byCode = new Map();
  for (const row of [
    ...((policyRules && policyRules.supplementalChapter99Rows) || []),
    ...supplementalChapter99Rows
  ]) {
    if (row?.htsno) {
      byCode.set(row.htsno, row);
    }
  }
  return [...byCode.values()];
}

function policyRuleToDutyCatalog(rule) {
  if (!rule) {
    return null;
  }
  return {
    group: rule.group || rule.program || "policy",
    label: rule.label || "政策附加税",
    shortLabel: rule.shortLabel || rule.group || "政策",
    rate: rule.rate ?? null,
    autoApply: rule.autoApply !== false,
    summaryZh: rule.summaryZh || `${rule.label || "政策附加税"} ${rule.code || ""}，税率 ${rule.rate == null ? "需判断" : `+${formatRateNumber(rule.rate)}%`}。`,
    exemptionStatus: rule.exemptionStatus || "条件适用",
    note: rule.note || `${rule.sourceName || "官方政策源"}；请按申报日期、原产国和排除项复核。`
  };
}

function matchesDefaultOriginCountry(rule) {
  const origin = state.policyRules?.defaultOriginCountry || fallbackPolicyRules.defaultOriginCountry || "China";
  const countries = rule.originCountries || [rule.country || ""];
  return countries.some((country) => !country || /^any$/i.test(country) || String(country).toLowerCase() === String(origin).toLowerCase());
}

function getPolicyInactiveMeta(rule, context = {}) {
  if (!rule) {
    return null;
  }
  const referenceDate = getPolicyReferenceDate(context);
  const start = parsePolicyDate(rule.effectiveFrom);
  const end = parsePolicyDate(rule.effectiveTo);
  if (start && referenceDate < start) {
    return {
      exemptionStatus: "未生效",
      summaryZh: `${rule.label || "政策税项"} ${rule.code || ""} 尚未生效，当前不计入估算。`,
      note: `${rule.sourceName || "官方政策源"} 显示生效时间为 ${formatPolicyDate(rule.effectiveFrom)}。`
    };
  }
  if (end && referenceDate >= end) {
    return {
      exemptionStatus: "已截止",
      summaryZh: `${rule.label || "政策税项"} ${rule.code || ""} 适用期已截止，当前不计入估算。`,
      note: `${rule.sourceName || "官方政策源"} 显示截止时间为 ${formatPolicyDate(rule.effectiveTo)}。`
    };
  }
  return null;
}

function getPolicyReferenceDate(context = {}) {
  const value = context.entryDate || context.referenceDate || "";
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function parsePolicyDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatPolicyDate(value) {
  const date = parsePolicyDate(value);
  return date ? date.toISOString().replace("T", " ").replace(".000Z", " UTC") : "--";
}

function isPolicyEffective(policy, date = new Date()) {
  const start = new Date(policy.effectiveFrom);
  return !Number.isNaN(start.getTime()) && date >= start;
}

function isPolicyActive(policy, date = new Date()) {
  if (!isPolicyEffective(policy, date)) {
    return false;
  }
  if (!policy.effectiveTo) {
    return true;
  }
  const end = new Date(policy.effectiveTo);
  return Number.isNaN(end.getTime()) || date < end;
}

function getTemporary122Inactive(context = {}) {
  const referenceDate = getPolicyReferenceDate(context);
  if (isPolicyActive(temporary122Policy, referenceDate)) {
    return null;
  }
  const end = new Date(temporary122Policy.effectiveTo);
  if (Number.isNaN(end.getTime()) || referenceDate < end) {
    return null;
  }
  return {
    exemptionStatus: "已截止",
    summaryZh: "122 临时关税适用期已截止，当前不自动计入 +10%。",
    note: `${temporary122Policy.sourceName} 显示 9903.03.01 适用至 2026-07-24 00:01 美东；当前估算改按新301强迫劳动规则复核。`
  };
}

function getTemporary122Choice(row, context = {}) {
  const section232Matches = context.section232Matches || [];
  if (!hasVehiclePartsSection232Match(section232Matches) && !isPotentialVehiclePartsSection232(row)) {
    return null;
  }

  return {
    exemptionStatus: "多选1",
    summaryZh: "122 临时关税与车辆零配件 232 项存在多选一关系；当前列出 9903.03.01 但不自动计入，请按实际车型/零配件适用项选择。",
    note: "如适用 232-汽车零配件 9903.94.05、9903.94.06 或 232-重型汽车零配件 9903.74.08，不应同时叠加 122 临时关税；如车辆 232 项不适用，可人工选择 122。"
  };
}

function getTemporary122Exemption(row, context = {}) {
  const section232Matches = context.section232Matches || [];
  const hasSection232Match = section232Matches.some((match) => match.autoApply !== false && isSection232Code(match.code));
  const exclusion = getTemporary122Exclusion(row, { hasSection232Match });
  if (!exclusion) {
    return null;
  }

  const exemptionCode = exclusion.code || "9903.03.06";
  return {
    code: exemptionCode,
    summaryZh: `122 临时关税有关联，但该商品属于 ${exclusion.label}，当前不计入 +10%。`,
    note: `9903.03.01 排除 9903.03.02-9903.03.11 所列商品；${exclusion.note}`
  };
}

function getTemporary122Exclusion(row, context = {}) {
  const annexIiMatch = findTemporary122AnnexIiExclusion(row);
  if (annexIiMatch) {
    return {
      code: "9903.03.03",
      label: `Annex II 排除清单 ${formatStaticHtsDigits(annexIiMatch)}`,
      note: `${state.section122ExclusionsSource}列明 ${formatStaticHtsDigits(annexIiMatch)}，122 临时关税不自动加征。`
    };
  }

  if (context.hasSection232Match || isPotentialTemporary122Section232Exempt(row)) {
    return {
      label: "9903.03.06 所列钢、铝、铜、车辆零配件或其他 232 排除范围",
      note: "当前 HTS 命中 232/金属/车辆类排除规则，122 临时关税不自动加征。"
    };
  }

  if (isPotentialTemporary122SemiconductorExempt(row)) {
    return {
      label: "9903.03.06 所列半导体相关商品排除范围",
      note: "当前 HTS 为 8524.91 平板显示模块，按 9903.03.06 半导体相关商品排除范围处理，122 临时关税不自动加征。"
    };
  }

  return null;
}

function findTemporary122AnnexIiExclusion(row) {
  const hts = normalizeStaticHtsDigits(row.htsno);
  if (!hts) {
    return "";
  }
  return (state.section122ExclusionPrefixes || [])
    .find((prefix) => prefix && (hts === prefix || hts.startsWith(prefix))) || "";
}

function isPotentialTemporary122Section232Exempt(row) {
  const hts = normalizeHtsCode(row.htsno);
  const description = `${row.description || ""} ${row.descriptionZh || ""}`.toLowerCase();
  return /^(72|73|74|76|83)/.test(hts) || /steel|iron|aluminum|aluminium|copper|铝|钢|铁|铜/.test(description);
}

function isPotentialTemporary122SemiconductorExempt(row) {
  const hts = normalizeHtsCode(row.htsno);
  const description = `${row.description || ""} ${row.descriptionZh || ""}`.toLowerCase();
  return /^852491/.test(hts) || /flat panel display module|liquid crystal|liquid crystals|semiconductor|平板显示|液晶|半导体/.test(description);
}

function hasVehiclePartsSection232Match(matches = []) {
  return matches.some((match) => isVehiclePartsSection232Code(match.code));
}

function isPotentialVehiclePartsSection232(row) {
  const hts = normalizeHtsCode(row.htsno);
  return /^8708/.test(hts);
}

function inferDutyRuleByCode(code) {
  if (/^9903\.(88|91|92)\.\d{2}$/.test(code)) {
    return {
      group: "301",
      label: "301-对中加征",
      shortLabel: "301",
      autoApply: true,
      summaryZh: `301 中国原产商品附加税，编码 ${code}，税率按已加载的 USITC Chapter 99 读取。`,
      exemptionStatus: "需复核",
      note: "来自商品脚注的中国原产商品附加税，请结合原产国、排除清单和申报日期确认。"
    };
  }
  if (/^9903\.90\.\d{2}$/.test(code)) {
    return {
      group: "other",
      label: "其他国家附加税",
      shortLabel: "其他",
      autoApply: false,
      summaryZh: `其他国家或特殊条件附加税，编码 ${code}。`,
      exemptionStatus: "条件适用",
      note: "该类编码通常受原产国或 Column 2 条件限制，默认不计入中国原产商品估算。"
    };
  }
  return {};
}

function getSection232WoodProductMatches(row) {
  const digits = normalizeStaticHtsDigits(row?.htsno);
  if (!digits) {
    return [];
  }
  return section232WoodProductRules
    .filter((rule) => (rule.prefixes || []).some((prefix) => digits.startsWith(prefix)))
    .map((rule) => {
      const matchedPrefix = (rule.prefixes || []).find((prefix) => digits.startsWith(prefix)) || digits;
      return {
        code: rule.code,
        htsMatch: formatStaticHtsDigits(matchedPrefix),
        normalizedMatch: matchedPrefix,
        context: rule.context,
        material: rule.material,
        label: rule.label,
        confidence: matchedPrefix === digits ? "exact" : "prefix",
        rate: rule.rate,
        autoApply: true,
        alternatives: 1,
        source: rule.source,
        sourceUrl: rule.sourceUrl,
        summaryZh: rule.summaryZh,
        note: rule.note
      };
    });
}

function mergeSection232Matches(matches = []) {
  const merged = new Map();
  for (const match of matches) {
    if (!match?.code) {
      continue;
    }
    const key = `${match.code}|${normalizeStaticHtsDigits(match.normalizedMatch || match.htsMatch || "") || normalizeStaticHtsDigits(match.hts || "")}`;
    const existing = merged.get(key);
    merged.set(key, existing ? { ...existing, ...match } : match);
  }
  return [...merged.values()];
}

function buildSection232Rules(row, data) {
  if (data?.value?.length) {
    return data.value.map((match) => createSection232Rule(match, data.source));
  }

  const transferPending = transferAlerts(row.htsno,state.syncSources).some(entry=>entry.id==="section232");
  const sourceText = data?.source?.fetchedAt ? `已查询 CBP Metals HTS List，更新时间 ${data.source.fetchedAt}。` : "已查询 CBP Metals HTS List。";
  return [{
    code: "232-no-match",
    group: "232",
    label: dutyRuleCatalog["232-steel-aluminum"].label,
    shortLabel: "232",
    rate: null,
    autoApply: false,
    summaryZh: transferPending ? "232 换号待核。旧号关联的条款尚未确认适用于新号，暂未计入，不能据此认定豁免。" :
      "CBP 232 Metals HTS List 未命中此 HTS，当前不自动计入 232。",
    exemptionStatus: transferPending || isPotentialSteelAluminum(row) ? "需复核" : "不计入",
    note: `${sourceText} 如产品含钢/铝/铜成分或以套装申报，请人工复核材质和 9903 编码。`,
    source: "section232"
  }];
}

function createSection232Rule(match, source = {}) {
  const sourceName = source?.name || match.source || "CBP Metals HTS List";
  const matchedHts = match.htsMatch ? `匹配 ${match.htsMatch}` : "匹配官方清单";
  const alternatives = match.alternatives > 1 ? `；同一 HTS 存在 ${match.alternatives} 个条件项，需按实际货物选择` : "";
  const material = match.material || {
    code: "metal-unspecified",
    label: "金属制品",
    shortLabel: "金属",
    detailLabel: "金属制品"
  };
  const materialLabel = material.detailLabel || material.label || "金属制品";
  const nonStackedNote = match.nonStackedBy
    ? `当前已选择车辆零部件税项 ${match.nonStackedBy}；依据车辆232非叠加规则，本项金属232不重复计入。`
    : "";
  return {
    code: match.code || "232-no-match",
    group: "232",
    label: match.label || `232-${materialLabel}加征`,
    shortLabel: "232",
    rate: match.rate ?? null,
    autoApply: match.autoApply !== false,
    choiceGroup: match.choiceGroup || "",
    choiceValue: match.choiceValue || match.code || "",
    choiceSelected: Boolean(match.choiceSelected),
    choiceRank: match.choiceRank || 0,
    summaryZh: `${match.summaryZh || `${sourceName} ${matchedHts}，材质归类为${materialLabel}，对应 ${match.code || "未命中"}。`}${nonStackedNote ? ` ${nonStackedNote}` : ""}`,
    exemptionStatus: match.nonStackedBy ? "不重复计入" : match.autoApply === false ? "需复核" : "官方匹配",
    note: `${match.note || match.context || "Section 232 metals list"}${alternatives}${nonStackedNote ? `；${nonStackedNote}` : ""}`,
    material,
    source: "section232"
  };
}

function mergeAdditionalDutyRules(rules) {
  const merged = new Map();
  for (const rule of rules) {
    const key = /^99\d{2}\.\d{2}\.\d{2}$/.test(rule.code || "")
      ? rule.code
      : `${rule.label}|${rule.code}`;
    const existing = merged.get(key);
    if (!existing || rule.source === "section232") {
      merged.set(key, existing ? { ...existing, ...rule } : rule);
    }
  }
  return [...merged.values()];
}

function mergeAdditionalDutyBreakdown(items) {
  const merged = new Map();
  for (const item of items) {
    const key = `${item.group || item.shortLabel || "CH99"}|${item.code || ""}`;
    const existing = merged.get(key);
    if (existing) {
      existing.rate = roundRate(existing.rate + item.rate);
      existing.hasPossibleExemption = existing.hasPossibleExemption || item.hasPossibleExemption;
    } else {
      merged.set(key, { ...item, rate: roundRate(item.rate) });
    }
  }
  return [...merged.values()];
}

function isSection232Code(code) {
  return isVehiclePartsSection232Code(code) || /^9903\.(76|80|81|82|83|84|85)\.\d{2}$/.test(String(code || ""));
}

function isVehiclePartsSection232Code(code) {
  return vehiclePartsSection232CodeSet.has(String(code || ""));
}

function isPotentialSteelAluminum(row) {
  const hts = String(row.htsno || "").replace(/\./g, "");
  const description = `${row.description || ""} ${row.descriptionZh || ""}`.toLowerCase();
  return /^(72|73|76|83)/.test(hts) || /steel|iron|aluminum|aluminium|铝|钢|铁/.test(description);
}

function getSection232CodeHint(row) {
  const hts = String(row.htsno || "").replace(/\./g, "");
  if (/^(72|73)/.test(hts)) {
    return "9903.81/9903.82 钢铁及衍生品";
  }
  if (/^76/.test(hts)) {
    return "9903.85/9903.82 铝及衍生品";
  }
  return "多组 9903 编码";
}

function formatRateDisplay(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }
  if (/^free$/i.test(text)) {
    return "Free (0%)";
  }
  if (/^no change\.?$/i.test(text)) {
    return "No change";
  }
  return text;
}

function formatMiniRateDisplay(value) {
  const text = String(value || "").trim();
  if (/^free$/i.test(text)) {
    return "Free";
  }
  return formatRateDisplay(value);
}

function normalizeRuntimeAdditionalDutyCodes(row, codes = []) {
  const digits = normalizeStaticHtsDigits(row?.htsno);
  const values = new Set((Array.isArray(codes) ? codes : [codes]).filter(Boolean).map(String));
  if (!digits) {
    return [...values].sort();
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
  const exclusionHeading = listedExclusionHeading(row?.htsno, values);
  if (exclusionHeading) values.add(exclusionHeading);
  // A conditional entry requests the official heading for verification only.
  const product = conditionalExclusionFor(row?.htsno);
  if (product && values.has(product.baseCode)) values.add("9903.88.69");
  return [...values].sort();
}

function getCompoundGeneralDutyParts(compound) {
  if (!compound) {
    return [];
  }

  return [
    compound.fixedEach
      ? `每件固定税 ${money.format(compound.fixedEach)}`
      : "",
    compound.caseRate
      ? `机芯/外壳 ${formatRateNumber(compound.caseRate)}%`
      : "",
    compound.strapRate
      ? `表带/表链 ${formatRateNumber(compound.strapRate)}%`
      : "",
    compound.batteryRate
      ? `电池 ${formatRateNumber(compound.batteryRate)}%`
      : ""
  ].filter(Boolean);
}

function getCompoundGeneralDutyUsageParts(compound) {
  if (!compound) {
    return [];
  }

  return [
    compound.fixedEach
      ? `每件按 ${money.format(compound.fixedEach)} 固定税`
      : "",
    compound.caseRate
      ? `机芯/外壳价值适用 ${formatRateNumber(compound.caseRate)}%`
      : "",
    compound.strapRate
      ? `表带/表链价值适用 ${formatRateNumber(compound.strapRate)}%`
      : "",
    compound.batteryRate
      ? `电池价值适用 ${formatRateNumber(compound.batteryRate)}%`
      : ""
  ].filter(Boolean);
}

function getGeneralRateNote(row, mode = "detail") {
  const compound = parseCompoundGeneralDuty(row?.general);
  if (!compound) {
    return "";
  }

  const parts = getCompoundGeneralDutyUsageParts(compound).join("，");
  if (mode === "table") {
    return `复合普通税率：${parts}；不含对应部件时该部分按 0。`;
  }

  return `官方基础普通税率按部件价值拆分：${parts}。商品不含对应部件或该部件价值为 0 时，该部分税额按 0 估算。`;
}

function renderGeneralRateCell(row) {
  const rate = formatRateDisplay(row?.general) || "--";
  const note = getGeneralRateNote(row, "table");
  return `
    <span>${escapeHtml(rate)}</span>
    ${note ? `<small class="rate-note table-rate-note">${escapeHtml(note)}</small>` : ""}
  `;
}

function renderGeneralRateDetail(row) {
  const rate = formatRateDisplay(row?.general) || "--";
  const note = getGeneralRateNote(row, "detail");
  return `
    <span>${escapeHtml(rate)}</span>
    ${note ? `<small class="rate-note detail-rate-note">${escapeHtml(note)}</small>` : ""}
  `;
}

function renderMiniGeneralRateNote(row) {
  if (!els.miniGeneralRateNote) {
    return;
  }

  const note = getGeneralRateNote(row, "detail");
  els.miniGeneralRateNote.textContent = note;
  els.miniGeneralRateNote.classList.toggle("hidden", !note);
}

function revealMobileDetail() {
  if (!window.matchMedia?.("(max-width: 1120px)").matches || !state.selected) return;
  els.detailTab.focus({preventScroll:true});
  els.railTabs.parentElement.scrollIntoView({block:"start"});
}

function selectFirstSelectable() {
  const index = state.visibleRows.findIndex((row) => row.htsno);
  if (index >= 0) {
    selectRow(index);
  } else {
    state.selected = null;
    renderDetail(null);
  }
}

function selectRow(index) {
  const row = state.visibleRows[index];
  if (!row || !row.htsno) {
    return;
  }

  if (!state.selected || rowKey(state.selected) !== rowKey(row)) resetProductInputs();
  state.selected = row;
  renderRows(state.visibleRows);
  renderDetail(row);
  if (state.origin !== "CN") return showOriginReference(row);
  els.calcTab.disabled = false;
  updateFeeRuleMatches(row);
  applyRate(row);
  const pending = loadAdditionalDuties(row);
  loadCottonAssessment(row);
  return pending;
}

function renderDetail(row) {
  els.generalTitle.textContent = "普通税率";
  els.combinedTitle.textContent = state.origin === "CN" ? "综合估算税率" : "两项试算";
  els.surchargeTitle.textContent = state.origin === "CN" ? "附加税小计" : "新301";
  setRail(row ? "detail" : "idle");
  if (!row) {
    resetProductInputs();
    state.additionalDutyRequestId += 1;
    state.additionalDutyBreakdown = [];
    state.compoundGeneralDuty = null;
    state.feeMatches = [];
    state.certificationMatches = [];
    state.manualAssessments = {};
    renderCompoundDutyPanel(null);
    renderFeeRulePanels();
    els.generalRate.readOnly = false;
    state.cottonAssessmentRequestId += 1;
    resetCottonAssessment("选择 HTS CODE 后自动检查棉费；其他专项费用可按官方或报关资料手动录入。");
    renderClassificationPath(null);
    els.miniGeneralRate.textContent = "--";
    renderMiniGeneralRateNote(null);
    els.surchargeRate.textContent = "--";
    els.surchargeBreakdown.textContent = "构成：未选择；不含普通关税及 MPF/HMF";
    els.restrictionList.textContent = "未选择商品";
    els.detailGeneral.innerHTML = "--";
    els.detailSpecial.textContent = "--";
    els.detailOther.textContent = "--";
    els.detailUnits.textContent = "--";
    els.additionalDutyList.textContent = "未选择商品";
    renderCertificationPanel(null);
    els.detailNotes.innerHTML = "";
    return;
  }

  renderClassificationPath(row);
  els.classificationPath.open = false;
  renderProductSources(row);
  const piece = pieceRule(row.general);
  els.miniGeneralRate.textContent = piece ? piece.rate + "%" : formatMiniRateDisplay(row.general) || "--";
  els.unitRate.textContent = piece ? "+ " + piece.cents + "¢/件" : "";
  renderMiniGeneralRateNote(row);
  els.surchargeRate.textContent = "读取中";
  els.surchargeBreakdown.textContent = "正在核对 Chapter 99 附加税项";
  els.restrictionList.innerHTML = `<div class="restriction-empty">正在读取附加税项...</div>`;
  els.detailGeneral.innerHTML = renderGeneralRateDetail(row);
  els.detailSpecial.textContent = formatRateDisplay(row.special) || "--";
  els.detailOther.textContent = formatRateDisplay(row.other) || "--";
  els.detailUnits.textContent = row.units?.length ? row.units.join(", ") : "--";
  updateCertificationMatches(row);

  const notes = [];
  if (row.additionalDuties) {
    notes.push(`Additional duties: ${row.additionalDuties}`);
  }
  if (row.quotaQuantity) {
    notes.push(`Quota: ${row.quotaQuantity}`);
  }
  if (row.effectivePeriod) {
    notes.push(`Effective: ${row.effectivePeriod}`);
  }
  for (const note of row.footnotes || []) {
    notes.push([note.columns, note.value].filter(Boolean).join(": "));
  }

  els.detailNotes.innerHTML = notes.map((note) => `<div class="note">${escapeHtml(note)}</div>`).join("");
}

function renderClassificationPath(row) {
  els.classificationPath.classList.toggle("hidden", !row);
  if (!row) return;
  const path = [...(row.classificationPath || []), row];
  const title = productTitle(path, getPreferredDescriptionZh, englishDescription);
  const chapter = getChapterTitle(row.htsno.slice(0, 2));
  const coverage = path.filter(getPreferredDescriptionZh).length;
  const draft = [...title.context, row].some(item => state.descriptionMethods[englishDescription(item)]==="local-glossary");
  els.railProduct.textContent = title.title;
  els.productEnglish.textContent = title.english;
  els.productEnglish.dataset.context = title.context.length ? "leaf" : "";
  els.translationLabel.textContent = !title.chinese ? "英文原文" : draft ? "初译待核" :
    state.descriptionMethods[englishDescription(row)]==="deterministic:chemical-structured" ? "结构化参考" : "参考译文";
  els.pathCoverage.textContent = `中文 ${coverage}/${path.length} 级`;
  els.pathPreview.textContent = title.preview;
  els.pathCoverage.title = "按商品归类层级统计，不含章名。中文仅供参考，归类请核对英文。";
  els.pathCrumbs.textContent = [`第 ${chapter.code} 章`, ...path.map(item => item.htsno).filter(Boolean)].join("  ›  ");
  const bilingual = els.pathLanguage.getAttribute?.("aria-pressed")==="true";
  els.classificationPathList.classList.toggle("bilingual", bilingual);
  els.classificationPathList.innerHTML = [{ htsno: chapter.code, descriptionEn: chapter.titleEn, descriptionZh: chapter.titleZh }, ...path]
    .map((item, index) => {
      const code = item.htsno || "";
      const zh = getPreferredDescriptionZh(item);
      const en = englishDescription(item);
      const label = index === 0 ? `第 ${chapter.code} 章` : code || "上级分类";
      const leaf = index === path.length;
      const note = !zh ? "仅英文" : state.descriptionMethods[en]==="local-glossary" ? "初译待核" : "";
      const copy = code ? `<button class="text-action" type="button" data-copy-code="${escapeHtml(code)}" aria-label="复制编码 ${escapeHtml(code)}">复制编码</button>` : "";
      return `<li>
        <div><b>${escapeHtml(label)}${note ? `<small>${note}</small>` : ""}</b>${copy}</div>
        ${leaf ? "<span>当前商品 · 原文见上方</span>" : `<span lang="${zh ? "zh-CN" : "en"}">${escapeHtml(zh || en)}</span>
        ${zh && en ? `<p lang="en">${escapeHtml(en)}</p>` : ""}`}
      </li>`;
    }).join("");
  els.otherRates.open = els.sourceFold.open = false;
  setFavoriteState();
}

function renderProductSources(row) {
  if (!row) return;
  const links = state.syncSources || [];
  els.productSources.innerHTML = `<p>${originOptions[state.origin][0]}原产 · 美国进口 · ${escapeHtml(els.releaseBadge.textContent)}</p>
    <a target="_blank" rel="noopener noreferrer" href="https://hts.usitc.gov/search?query=${encodeURIComponent(row.htsno)}">在 USITC 查看税号原文 ↗</a>` +
    links.filter(s => (state.origin === "CN" || ["htsStatus","chapter99","policyRules","fdaFlags","epaFlags"].includes(s.id)) && s.id !== "translations" && s.id !== "adcvdOfficial" && sourceHealth(s).status !== "expired").map(s => {
      const info = sourceHealth(s);
      const url = s.state?.detail?.sourceUrl || s.url || "";
      const name = escapeHtml(s.sourceName || s.name);
      return `<div>${/^https:\/\//i.test(url) ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>` : name}
        <small>${info.label} ${escapeHtml(info.version || "待核")}${info.notes ? " · " + escapeHtml(info.notes) : ""}</small></div>`;
    }).join("");
}

function finishProduct(row, adItems, rules = []) {
  if (row !== state.selected) return;
  const combined = combinedRate(row.general, els.surchargeRate.textContent);
  const piece = pieceRule(row.general);
  const unit = piece && combined !== "待核算" ? `+ ${piece.cents}¢/件` : "";
  els.combinedRate.textContent = combined;
  els.combinedUnit.textContent = unit;
  els.adMatches.innerHTML = adItems.join("") || '<span>AD/CVD · 未匹配案件，仍需核对商品范围</span>';
  const transfers = transferAlerts(row.htsno, state.syncSources);
  const caseAlerts = transfers.filter(t=>t.id==="adcvdLocal");
  if (caseAlerts.length) {
    const previous = caseAlerts.map(t=>{
      const guide = splitGuide(t.previous);
      return '<a href="'+escapeHtml(guide?.url || t.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(t.previous)+' ↗</a>';
    });
    const ids = key=>[...new Set(caseAlerts.flatMap(t=>t[key]))].map(caseLink).join(" / ");
    const missing = ids("missing"), present = ids("currentCases");
    const detail = [present && "同案列明 "+present, missing && "同案关联待核 "+missing].filter(Boolean).join(" · ");
    els.adMatches.innerHTML += '<p class="estimate-notice">双反旧号 '+previous.join("、")+
      (detail ? "<br>"+detail : "")+"。仅供核对书面范围，不沿用旧号税率，也不能据此判定豁免。</p>";
  }
  const pending232Transfers = transfers.filter(t=>t.id==="section232");
  if (pending232Transfers.length) {
    const code = normalizeStaticHtsDigits(row.htsno);
    const guides = pending232Transfers.map(t=>splitGuide(t.previous)).filter(Boolean);
    const prev = guides.map(g=>'<a href="'+escapeHtml(g.url)+'" target="_blank" rel="noopener noreferrer">'+
      escapeHtml(g.previous)+' ↗</a>').join("、");
    const label = guides[0]?.options.find(o=>o.code===code)?.label;
    const coverage = mergedCoverage(pending232Transfers.map(t=>t.coverage));
    els.adMatches.innerHTML += '<p class="estimate-notice transfer-232"><strong>232 换号待核</strong> · 旧号 '+prev+
      (label ? "<br>"+escapeHtml(label) : "")+renderNoteCoverage(coverage)+"<br>"+transferChecklist(code,coverage)+"</p>";
  }
  for (const entry of transfers.filter(t=>t.id!=="adcvdLocal" && t.id!=="section232")) {
    const guide = splitGuide(entry.previous);
    const label = guide?.options.find(item=>item.code===normalizeStaticHtsDigits(row.htsno))?.label;
    els.adMatches.innerHTML += `<p class="estimate-notice">${escapeHtml(entry.source)} · 旧号 ${escapeHtml(entry.previous)} 已换号。${label ? "当前分支为" + escapeHtml(label) + "。" : ""}${entry.missing.length ? "两表仍有 " + entry.missing.length + " 项标记差异，详见数据中心。" : ""}请核对新号适用范围，不自动继承旧规则。 <a href="${escapeHtml(guide?.url || entry.url)}" target="_blank" rel="noopener noreferrer">USITC 对照表 ↗</a>${renderNoteCoverage(entry.coverage)}</p>`;
  }
  const pending = rules.some(rule => rule.ustrProductCondition?.available && !rule.exclusionApplies);
  const excluded = rules.filter(rule => rule.exclusionApplies || rule.exempt).map(rule => rule.code);
  const risks = [rules.some(rule=>rule.ustrReview) ? "301 排除期限请复核" : "", transfers.length ? "旧税号关联待核" : "", state.dutyError ? "附加税数据不全" : "", pending ? "产品排除待确认" : "",
    excluded.length ? `${excluded.length} 项已排除` : "", state.adAlert ? "AD/CVD 待核" : "",
    !state.epaFlags || !state.fdaFlags ? "监管标记未完整加载" : "",
    state.certificationMatches.length ? `监管提示 ${state.certificationMatches.length} 项` : ""].filter(Boolean);
  if (!risks.length) risks.push("当前未匹配监管提示，仍需核对商品用途");
  els.riskSummary.innerHTML = risks.map(text => `<span class="${text.includes("已排除") ? "cleared" : text.includes("未匹配") ? "neutral" : ""}">${escapeHtml(text)}</span>`).join("");
  const details = [els.surchargeBreakdown.textContent, state.adAlert, risks.join(" · "),
    ...state.certificationMatches.map(match => match.nameZh)].filter(Boolean).join(" / ");
  const snapshot = { origin: "CN", code: row.htsno, title: els.railProduct.textContent, general: row.general || "--",
    surcharge: els.surchargeRate.textContent, combined: [combined, unit].filter(Boolean).join(" "),
    day: easternDay(new Date()), time: Date.now(), details };
  state.currentResult = snapshot;
  els.copyProduct.disabled = false;
  if (!state.dutyError) {
    library.viewed = updateViewed(library.viewed, snapshot);
    persistLibrary();
  }
}

function setFavoriteState() {
  const active = library.favorites.some(item => item.code === state.selected?.htsno);
  els.favoriteProduct.textContent = active ? "★ 已收藏" : "☆ 收藏";
  els.favoriteProduct.setAttribute("aria-pressed", String(active));
}

function persistLibrary() {
  try {
    localStorage.setItem("hts-product-library-v1", JSON.stringify(library));
    return true;
  } catch { return false; }
}

function showProductMessage(message) {
  els.actionMessage.textContent = message;
  clearTimeout(state.actionTimer);
  state.actionTimer = setTimeout(() => { els.actionMessage.textContent = ""; }, 2600);
}

async function copyProductText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showProductMessage("已复制到剪贴板");
  } catch {
    window.prompt("浏览器未允许自动复制，请手动复制", text);
  }
}

function populateLibrary() {
  const draw = (item, index, favorite) => `<div>
    <button type="button" data-lookup="${escapeHtml(item.code)}" class="text-action"><b>${escapeHtml(item.code)}</b>
      <span>${escapeHtml(item.title)}</span>${favorite ? "" : `<small>${escapeHtml(item.day)} · 综合估算 ${escapeHtml(item.combined)}</small>`}</button>
    ${favorite ? `<button class="text-action" data-remove="${index}">移除</button>` :
      `<button class="text-action" data-compare="${index}" ${state.currentResult ? "" : "disabled"}>与当前对比</button>`}</div>`;
  els.favoritesList.innerHTML = library.favorites.map((item, i) => draw(item, i, true)).join("") || "还没有收藏";
  els.viewedList.innerHTML = library.viewed.map((item, i) => draw(item, i, false)).join("") || "暂无对比记录";
  els.comparison.innerHTML = state.currentResult ? "" : "先查询商品，再选择历史记录进行对比。";
  els.clearViewed.disabled = !library.viewed.length;
}

function originSourcesChanged(report) {
  if (!state.syncSources || !shouldUseStaticApi()) return false;
  return Object.entries(report.dates).some(([id,stamp])=>{
    const source = state.syncSources.find(s=>s.id===id);
    return !source || source.checkFailed || source.state?.status!=="ok" ||
      source.state.detail?.fetchedAt!==stamp || source.state.detail?.retainedPreviousRows ||
      source.state.detail?.retainedPreviousRules || source.audit?.invalid || source.audit?.warning;
  });
}

function renderOriginEstimate() {
  const report = state.originReport;
  if (!report || state.origin==="CN") return;
  const zh = originOptions[state.origin][0];
  if (!report.issue && originSourcesChanged(report)) {
    state.originReport = {issue:"数据中心的税表或政策已变化。请刷新页面，重新选择试算条件。"};
    return renderOriginEstimate();
  }
  if (report.issue) {
    els.originInputs.classList.add("hidden");
    els.originDate.textContent = els.originEvidence.innerHTML = "";
    els.originMessage.textContent = els.surchargeBreakdown.textContent = report.issue;
    els.restrictionList.innerHTML = "待核 · " + escapeHtml(report.issue);
    els.surchargeTitle.textContent = "新301";
    els.combinedTitle.textContent = "两项试算";
    els.surchargeRate.textContent = els.combinedRate.textContent = "待核";
    els.combinedUnit.textContent = els.unitRate.textContent = "";
    els.generalTitle.textContent = "普通税率";
    els.miniGeneralRate.textContent = formatMiniRateDisplay(state.selected.general) || "--";
    els.originTotal.textContent = els.originBase.textContent = els.originExtra.textContent = "—";
    return;
  }
  const stale = Date.now() >= report.staleAt;
  const dateText = (stale ? "历史快照 · 更新已延迟" : "数据快照") + " · 美东 " +
    easternDay(new Date(report.asOf)) + " · HTS 2026 Rev 24";
  els.originDate.textContent = dateText;
  const result = originScenario(report, els.originScenario.value, els.originValue.value, els.originQuantity.value);
  const conditional = result?.combined == null && !report.excluded;
  const excluded = result?.exclusion || (report.excluded ? "9903.05.86" : "");
  const extra = (excluded ? 0 : report.rate) + "%";
  els.surchargeTitle.textContent = conditional ? "新301若适用" : excluded ? "新301已排除" : "新301假设";
  els.surchargeRate.textContent = extra;
  els.combinedTitle.textContent = stale ? "历史两项" : "两项试算";
  els.combinedRate.textContent = result?.combined == null ? "待核" : result.combined+"%";
  els.combinedUnit.textContent = result?.combined != null && result.cents ? "+ "+result.cents+"¢/件" : "";
  const agreementNote = !report.agreement ? "" : report.allowAgreement ?
    "只有核实原产资格、证明材料且按 USMCA 免税申报，才能选择协定情形。普通税率 Free 或特别栏 S 本身不足以排除新301。" :
    "本税号的 USMCA 待单独核实。配额、S+ 及特殊章节未自动处理。";
  const reason = report.excluded ? report.eight+" 列入注释 52(b)，按 9903.05.86 排除本项。" :
    result?.agreement ? "按已确认的 USMCA 免税申报情形，依据 "+report.agreement+" 排除本项。" :
    conditional ? "排除条件待核，按条款税率展示可能金额，暂不合计。" :
    "假设商品不适用任何排除，按普通税率加新301试算。";
  const purposes = {"9903.05.87":"特定商品", "9903.05.88":"民用航空", "9903.05.89":"医药用途"};
  const hint = !report.excluded && report.hints.length ?
    "请核对 "+report.hints.map(code=>code+" "+purposes[code]).join("、")+" 的商品范围和用途。" : "";
  els.surchargeBreakdown.textContent = dateText+"。"+reason+
    (annualPreview(report.release) ? " 新版预览，请按美国入境日期核对当期税表。" : "");
  els.originCondition.textContent = reason + hint + (result?.agreement ? "" : agreementNote);
  const scope = "9903.05.86–9903.05.92" + (report.agreement ? " 及 "+report.agreement : "");
  const heading = '<div class="origin-evidence"><b>'+zh+" · 新301 · "+report.code+" · 条款税率 "+report.rate+"%</b>";
  const links =
    '<a target="_blank" rel="noopener noreferrer" href="https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887">CBP 执行指引 ↗</a> '+
    '<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(notePdf(report.release))+'#page=566">USITC 注释 52 ↗</a> '+
    (report.agreement ? '<a target="_blank" rel="noopener noreferrer" href="https://learning.usitc.gov/hts-docs/documents/General%20Note%2011.pdf">协定原产规则 ↗</a>' : "")+"</div>";
  const basis = "<p>需核对 "+scope+"。民航、医药、指定贸易措施重叠等条件不自动认定。</p>";
  const evidence = heading+basis+links;
  if (els.originEvidence.innerHTML !== evidence) els.originEvidence.innerHTML = evidence;
  els.restrictionList.innerHTML = heading+"<p>"+reason+hint+agreementNote+"</p>"+basis+links;
  els.originInputs.classList.toggle("hidden", !result);
  if (!result) {
    els.originMessage.textContent = "该普通税率包含尚未支持的计量或复合规则，需人工计税。"+reason+hint;
    return;
  }
  els.generalTitle.textContent = result.agreement ? "协定情形" : "普通税率";
  els.miniGeneralRate.textContent = result.base+"%";
  els.unitRate.textContent = result.cents ? "+ "+result.cents+"¢/件" : "";
  els.originPiece.classList.toggle("hidden", !result.cents);
  els.originBaseLabel.textContent = (result.agreement ? "协定 " : "普通关税 ") + result.base+"% " + els.unitRate.textContent;
  els.originExtraLabel.textContent = (conditional ? "若适用新301 " : "新301 ") + extra;
  els.originBase.textContent = result.issue ? "—" : money.format(result.baseAmount);
  els.originExtra.textContent = result.issue ? "—" : money.format(result.extraAmount);
  els.originTotal.textContent = result.total == null ? (conditional ? "待核" : "—") : money.format(result.total);
  els.originMessage.textContent = result.issue || (conditional ? "核实排除条件后再选择试算情形。" : "按未舍入金额加总，仅供比较。");
}

async function showOriginReference(row) {
  const request = ++state.additionalDutyRequestId;
  const origin = state.origin, zh = originOptions[origin][0];
  state.currentResult = state.originReport = null;
  state.additionalDutyBreakdown = [];
  state.dutyPending = false;
  els.copyProduct.disabled = true;
  els.surchargeRate.textContent = els.combinedRate.textContent = "核对中";
  els.surchargeTitle.textContent = "新301";
  els.combinedUnit.textContent = els.detailNotes.innerHTML = "";
  els.riskSummary.textContent = "仅试算普通关税和新301，不含 232、双反及其他税费。";
  els.adMatches.textContent = "尚未接入" + zh + "的 AD/CVD 案件。";
  els.surchargeBreakdown.textContent = els.restrictionList.textContent = els.originMessage.textContent = "正在核对税表和原产国条款…";
  els.additionalDutyList.textContent = "";
  clearEstimate("请使用原产国分项试算。");
  els.originHeading.textContent = zh+" → 美国 · 分项试算";
  els.originValue.value = els.originQuantity.value = els.originDate.textContent = els.originEvidence.innerHTML = "";
  els.originTotal.textContent = els.originBase.textContent = els.originExtra.textContent = "—";
  els.originInputs.classList.add("hidden");
  els.originScenario.value = "pending";
  let report;
  try {
    const [manifest,index,chapter,policy,exemptions] = await Promise.all(
      ["manifest","hts-search-index","chapter99","policy-rules","forced-labor-exemptions"].map(key=>loadStaticData(key+".json")));
    report = await assessOrigin({origin,row,manifest,index,chapter,policy,exemptions,now:Date.now()});
  } catch {
    report = {issue:"试算数据读取或校验失败，请重新加载后核对。"};
  }
  if (request!==state.additionalDutyRequestId || row!==state.selected || origin!==state.origin) return;
  state.originReport = report;
  els.originCharge.disabled = els.originCharge.hidden = !!report.excluded;
  els.originAgreement.disabled = els.originAgreement.hidden = !report.allowAgreement;
  els.originDefault.textContent = report.excluded ? "按列名排除 · 普通税率" : "排除条件待核 · 仅看分项";
  els.originScenario.disabled = !!report.excluded && !report.allowAgreement;
  renderOriginEstimate();
}


function changeOrigin(code) {
  if (!Object.hasOwn(originOptions, code) || code === state.origin) return;
  state.origin = code;
  state.additionalDutyRequestId++;
  state.cottonAssessmentRequestId++;
  resetProductInputs();
  const china = code === "CN";
  for (const button of [els.idleOrigin, els.originButton]) {
    button.textContent = originOptions[code][0] + " → 美国 ▾";
    button.setAttribute("aria-label", "选择原产国，当前" + originOptions[code][0] + "，进口美国");
  }
  els.calcTab.disabled = false;
  els.calcTab.setAttribute("aria-controls", china ? "calcPanel" : "originCalcPanel");
  els.calcTab.textContent = china ? "税费试算" : "分项试算";
  els.idleMpf.classList.toggle("hidden", !china);
  els.idleEstimate.textContent = china ? "填写完税价格和运输方式，查看分项金额。" : "查看普通关税和新301，按原产国选择试算情形。";
  els.manualCalc.classList.toggle("hidden", !china);
  els.favoriteProduct.classList.toggle("hidden", !china);
  els.copyProduct.classList.toggle("hidden", !china);
  const index = state.visibleRows.indexOf(state.selected);
  if (index >= 0) return selectRow(index);
  if (state.visibleRows.length) renderRows(state.visibleRows);
  renderDetail(null);
  renderLegacyLookup();
}

function bindProductActions() {
  els.backToQuery.addEventListener("click", () => {
    const input = state.mode === "chapter" ? els.chapterFilter : els.queryInput;
    input.focus({preventScroll:true});
    input.select();
    input.closest(".search-panel").scrollIntoView({block:"start"});
  });
  els.pathLanguage.addEventListener("click", () => {
    const bilingual = els.classificationPathList.classList.toggle("bilingual");
    els.pathLanguage.setAttribute("aria-pressed",String(bilingual));
  });
  els.originDialog.addEventListener("close", () => {
    if (els.originDialog.returnValue === "apply") changeOrigin(els.originSelect.value);
  });
  for (const button of [els.idleOrigin, els.originButton]) {
    button.addEventListener("click", () => {
      els.originDialog.returnValue = "";
      els.originSelect.value = state.origin;
      els.originDialog.showModal();
    });
  }
  els.favoriteProduct.addEventListener("click", () => {
    const code = state.selected?.htsno;
    if (!code) return;
    const index = library.favorites.findIndex(item => item.code === code);
    if (index >= 0) library.favorites.splice(index, 1);
    else library.favorites.unshift({ code, title: els.railProduct.textContent, origin: "CN" });
    setFavoriteState();
    if (!persistLibrary()) showProductMessage("无法写入本机，仅在本页保留");
  });
  els.copyProduct.addEventListener("click", () => {
    const item = state.currentResult;
    if (item) copyProductText([`${item.code} ${item.title}`, `${item.day} · 中国 → 美国`,
      `普通税率 ${item.general} · 附加税 ${item.surcharge} · 综合估算 ${item.combined}`,
      item.details, "估算未计入反倾销、反补贴及其他费用，须核对商品范围。"].join("\n"));
  });
  els.classificationPathList.addEventListener("click", event => {
    const code = event.target.closest("[data-copy-code]")?.dataset.copyCode;
    if (code) copyProductText(code);
  });
  els.openLibrary.addEventListener("click", () => { populateLibrary(); els.libraryDialog.showModal(); });
  els.libraryDialog.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { lookup, remove, compare } = button.dataset;
    if (lookup) {
      els.libraryDialog.close();
      search(lookup);
    } else if (remove != null || button === els.clearViewed) {
      if (remove != null) library.favorites.splice(Number(remove), 1);
      else library.viewed = [];
      persistLibrary();
      populateLibrary();
      setFavoriteState();
    } else if (compare != null && state.currentResult) {
      const older = library.viewed[compare];
      if (!older) return;
      els.comparison.innerHTML = `<div class="compare-grid"><b>中国 → 美国</b><b>当前</b><b>历史记录</b>
        ${Object.entries({ code: "税号", title: "商品", day: "查询日期", general: "普通税率", surcharge: "附加税", combined: "综合估算", details: "条件与风险" })
          .map(([key, label]) => `<b>${label}</b><span>${escapeHtml(state.currentResult[key])}</span><span>${escapeHtml(older[key])}</span>`).join("")}</div>`;
      els.comparison.scrollIntoView({block:"nearest"});
    }
  });
}

function getCertificationContextQuery() {
  if (state.dataKind === "search") {
    return state.lastQuery;
  }
  return els.chapterFilter?.value?.trim() || "";
}

// A polling failure or snapshot switch must also revoke evidence on an open product.
function setFdaReview(review) {
  const changed = state.fdaReview?.checkedAt !== review?.checkedAt;
  state.fdaReview = review;
  if (changed && state.selected) updateCertificationMatches(state.selected);
}

function updateCertificationMatches(row) {
  state.certificationMatches = matchCertificationRules(row, {
    query: getCertificationContextQuery(),
    epaFlags: state.epaFlags,
    fdaFlags: state.fdaFlags,
    fdaReview: state.fdaReview,
    now: Date.now()
  });
  renderCertificationPanel(row);
}

function renderCertificationPanel(row) {
  if (!els.certificationPanel || !els.certificationSummary || !els.certificationList) {
    return;
  }

  const matches = row ? state.certificationMatches || [] : [];
  els.certificationPanel.classList.toggle("hidden", !row);
  const missing = [!state.epaFlags && "EPA", !state.fdaFlags && "FDA"].filter(Boolean);
  els.certificationSummary.textContent = missing.length ? missing.join(" / ") + " 数据待核" : summarizeCertificationMatches(matches);
  els.certificationList.innerHTML = matches.length
    ? matches.map(renderCertificationItem).join("")
    : `<div class="certification-empty">现有数据未匹配监管提示。仍需按实际用途、材质及标签申报要求复核。</div>`;
}

function renderCertificationItem(match, index) {
  const meta = getCertificationStatusMeta(match.status);
  const source = match.flagSource;
  const extra = source ? `<small>${source.notice ? "与 CBP 历史公告一致" : "第三方表 · 申报前核对 ACE"} · 源表 ${escapeHtml(source.date || "日期待核")}</small>` : "";
  return `
    <details class="certification-item ${escapeHtml(meta.className)}">
      <summary>
        <span>
          <strong>${escapeHtml(index + 1)}. ${escapeHtml(match.nameZh)}</strong>
          <small>${escapeHtml(match.agency)} · ${escapeHtml(match.nameEn)}</small>${extra}
        </span>
        <em>${escapeHtml(meta.label)}</em>
      </summary>
      <div class="certification-detail">
        <p>${escapeHtml(match.summary)}</p>
        <p>${escapeHtml(match.explanation)}</p>
        <small>命中依据：${escapeHtml(match.matchedBy || "HTS/关键词规则")}</small>
        ${source ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">CustomsInfo 税号表 XLS ↗</a>` : ""}
        ${source?.notice ? `<a href="${escapeHtml(source.notice.url)}" target="_blank" rel="noopener noreferrer">CBP ${source.notice.id} · ${source.notice.date} ↗</a>` : ""}
        <a href="${escapeHtml(match.sourceUrl)}" target="_blank" rel="noopener noreferrer">官方指引 · ${escapeHtml(match.sourceName)}</a>
      </div>
    </details>
  `;
}

async function loadAdditionalDuties(row) {
  if (state.origin !== "CN") return showOriginReference(row);
  const requestId = ++state.additionalDutyRequestId;
  state.dutyPending = true;
  state.currentResult = null;
  els.copyProduct.disabled = true;
  els.adMatches.textContent = "正在核对 AD/CVD 案件…";
  els.combinedRate.textContent = "读取中";
  els.combinedUnit.textContent = "";
  els.riskSummary.innerHTML = "";
  state.dutyError = false;
  state.adAlert = "";
  clearEstimate("正在核对附加税项…");
  let rules = buildAdditionalDutyRules(row);
  state.additionalDutyBreakdown = [];
  els.additionalRate.value = "0";
  els.additionalDutyList.innerHTML = `<div class="empty-mini">正在读取附加税规则...</div>`;
  els.surchargeRate.textContent = "读取中";
  els.surchargeBreakdown.textContent = "正在核对 Chapter 99 附加税项";
  els.restrictionList.innerHTML = `<div class="restriction-empty">正在读取附加税规则...</div>`;

  try {
    const section232 = await api(
      `/api/section-232?hts=${encodeURIComponent(row.htsno)}&general=${encodeURIComponent(row.general || "")}`
    );
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }
    const runtimeWoodMatches = getSection232WoodProductMatches(row);
    const rowSelectionKey = rowKey(row);
    const vehicleChoice = resolveVehiclePartsDutyChoice(
      section232.value || [],
      state.vehicleDutySelections.get(rowSelectionKey) || ""
    );
    if (vehicleChoice.hasVehicleChoices) {
      state.vehicleDutySelections.set(rowSelectionKey, vehicleChoice.selectedChoice);
    }
    const section232Matches = mergeSection232Matches([
      ...runtimeWoodMatches,
      ...(vehicleChoice.matches || [])
    ]);
    const appliedChapter99Rules = getAppliedChapter99Rules(row, {
      section232Matches,
      appliedChapter99Rules: getSelectedVehicleChapter99Rules(vehicleChoice)
    });
    const policyContext = {
      section232Matches,
      vehicleDutyChoice: vehicleChoice.selectedChoice,
      appliedChapter99Rules
    };
    rules = mergeAdditionalDutyRules([
      ...buildAdditionalDutyRules(row, policyContext),
      ...buildSection232Rules(row, { ...section232, value: section232Matches })
    ]);
  } catch (error) {
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }
    state.dutyError = true;
    const fallbackSection232Matches = getSection232WoodProductMatches(row);
    rules = mergeAdditionalDutyRules([
      ...buildAdditionalDutyRules(row, {
        section232Matches: fallbackSection232Matches,
        appliedChapter99Rules: getAppliedChapter99Rules(row, { section232Matches: fallbackSection232Matches })
      }),
      ...fallbackSection232Matches.map((match) => createSection232Rule(match)),
      ...(fallbackSection232Matches.length ? [] : [{
        code: "232-read-error",
        label: dutyRuleCatalog["232-steel-aluminum"].label,
        shortLabel: "232",
        rate: null,
        autoApply: false,
        summaryZh: "232 官方清单读取失败，未自动计入。",
        exemptionStatus: "读取失败",
        note: error.message,
        source: "section232"
      }])
    ]);
  }

  let adCvdItems;
  try {
    const adCvd = await api(`/api/adcvd?hts=${encodeURIComponent(row.htsno)}`);
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }
    const shownConditions = new Set();
    adCvdItems = (adCvd.value || []).map(match=>{
      const text = match.guide?.text;
      const repeated = Boolean(text && shownConditions.has(text));
      if (text) shownConditions.add(text);
      return renderAdCvdRestrictionItem(match,repeated);
    });
    const warning = adCvd.warning || (adCvd.itaUnavailable ? "ITA 案件库不可用，仅列基础表线索。" : "");
    if (warning) adCvdItems.push('<div class="restriction-empty">'+escapeHtml(warning)+'请人工复核。</div>');
    if (adCvd.value?.length) state.adAlert = adCvd.value.some(x=>x.matchType==="scope-transfer")
      ? "AD/CVD 旧号与商品范围有关联，需复核公告及企业保证金率。未自动计税。"
      : adCvd.value.every(x=>x.evidence==="exclusion")
      ? "AD/CVD 书面范围含排除条款，请核对商品描述，未自动计税。"
      : adCvd.value.every(x=>x.matchType==="notice")
        ? "AD/CVD 调查公告提及该税号，当前适用状态待核，未自动计税。"
        : "AD/CVD 案件线索，需逐案核对范围、排除条款和保证金率。";
    if (warning) state.adAlert = warning + (state.adAlert || "请人工复核。");
    if (adCvd.value?.some(x=>x.deposit?.id==="A-570-904" && tableFor(x.deposit)))
      state.adAlert += " 活性炭复审表按美元/公斤计收。如适用，请先选择按重量试算。";
  } catch {
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }
    state.adAlert = "AD/CVD 数据读取失败，请另行核查。";
    adCvdItems = ['<div class="restriction-empty">反倾销 / 反补贴数据读取失败，请另行核查。</div>'];
  }

  const codes = rules
    .map((rule) => rule.code)
    .filter((code) => /^99\d{2}\.\d{2}\.\d{2}$/.test(code));

  if (!rules.length) {
    state.dutyPending = false;
    state.additionalDutyBreakdown = [];
    els.additionalDutyList.innerHTML = row.additionalDuties
      ? `<div class="additional-duty-item"><strong>官方附加税字段</strong><p>${escapeHtml(row.additionalDuties)}</p></div>`
      : `<div class="empty-mini">未从脚注提取到 Chapter 99 附加税项。</div>`;
    els.surchargeRate.textContent = "--";
    els.surchargeBreakdown.textContent = "未自动计入附加税；不含普通关税及 MPF/HMF";
    els.restrictionList.innerHTML = row.additionalDuties
      ? `<div class="restriction-empty">${escapeHtml(row.additionalDuties)}</div>`
      : `<div class="restriction-empty">未从脚注提取到 Chapter 99 附加税项。</div>`;
    els.calcMessage.textContent = `${state.baseRateMessage} 未提取到可自动带入的附加税率。`;
    finishProduct(row, adCvdItems, rules);
    calculate();
    return;
  }

  try {
    const data = codes.length
      ? await api(`/api/additional-duties?codes=${encodeURIComponent(codes.join(","))}`)
      : { value: [] };
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }

    const rowsByCode = chapter99Index(data.value);
    rules = applyChapter99ExclusionRules(rules, rowsByCode, row, getUstrExclusionContext(row));

    let additionalRate = 0;
    const additionalDutyBreakdown = [];
    const rateSummaries = [];
    const additionalDutyItems = [];
    const restrictionItems = [];

    for (const rule of rules) {
      const item = rowsByCode.get(rule.code) || {
        htsno: rule.code,
        descriptionZh: rule.note,
        description: rule.note,
        general: rule.rate == null ? "" : `The duty provided in the applicable subheading + ${rule.rate}%`
      };
      const parsed = rule.rate == null ? parseAdditionalPercent(item.general) : { auto: true, rate: rule.rate };
      const shouldAutoApply = rule.autoApply && !rule.exempt && !rule.exclusionApplies && parsed.auto && parsed.rate > 0;
      if (shouldAutoApply) {
        additionalRate += parsed.rate;
        additionalDutyBreakdown.push({
          group: rule.group || rule.shortLabel || "CH99",
          label: rule.label || "Chapter 99",
          shortLabel: rule.shortLabel || rule.group || "CH99",
          displayLabel: rule.material?.shortLabel
            ? `${rule.shortLabel || rule.group || "232"}-${rule.material.shortLabel}`
            : rule.shortLabel || rule.group || "CH99",
          code: item.htsno || rule.code || "",
          rate: parsed.rate,
          hasPossibleExemption: Boolean(rule.possibleExemptions?.length)
        });
        rateSummaries.push(`${rule.label} ${rule.code}: +${formatRateNumber(parsed.rate)}%`);
      }
      additionalDutyItems.push(renderAdditionalDutyItem(item, parsed, rule, shouldAutoApply));
      restrictionItems.push({
        rule,
        applied: shouldAutoApply,
        html: renderRestrictionItem(item, parsed, rule, shouldAutoApply)
      });
    }

    const renderedRestrictionItems = renderRestrictionGroups(restrictionItems);


    els.additionalDutyList.innerHTML = additionalDutyItems.join("");
    els.restrictionList.innerHTML = renderedRestrictionItems.join("");

    state.additionalDutyBreakdown = mergeAdditionalDutyBreakdown(additionalDutyBreakdown);
    const excludedRules = rules.filter((rule) => rule.exclusionApplies);
    const excludedSummary = excludedRules
      .map((rule) => `${rule.code} 已由 ${rule.exemptionCode} 排除，不计入`)
      .join("；");
    els.surchargeRate.textContent = state.dutyError ? "数据不全" : state.additionalDutyBreakdown.length || excludedRules.length
      ? `${formatRateNumber(additionalRate)}%`
      : "--";
    els.surchargeBreakdown.textContent = state.additionalDutyBreakdown.length
      ? `构成：${state.additionalDutyBreakdown
          .map((entry) => `${entry.displayLabel || entry.shortLabel} ${formatRateNumber(entry.rate)}%${entry.hasPossibleExemption ? "（有豁免）" : ""}`)
          .join(" + ")}；不含普通关税及 MPF/HMF`
      : "未自动计入附加税；不含普通关税及 MPF/HMF";
    const transfer232 = transferAlerts(row.htsno, state.syncSources).filter(entry=>entry.id==="section232");
    if (transfer232.length) {
      const coverage = mergedCoverage(transfer232.map(t=>t.coverage));
      const unresolved = [...new Set((coverage?.missing || []).map(v=>noteLabels[v.note]))];
      const listed = [...new Set((coverage?.present || []).map(v=>noteLabels[v.note]))];
      const level = coverage?.level;
      els.surchargeBreakdown.textContent += " · 232 换号待核，" +
        (listed.length ? (level==="exact" ? "十位号列名" : "仅上级税目列名")+listed.join("、")+"，需核对适用条件。" :
          level==="unlisted" ? checkedLists(coverage.groups)+"未列新号或上级税目，不能据此认定豁免。" : "第 99 章比对暂不可用。") +
        "小计未沿用旧号" +
        (unresolved.length ? "的" + unresolved.join("、") : "") + "加征。";
    }
    if (annualPreview(state.htsRelease)) els.surchargeBreakdown.textContent +=
      " · 新版预览，"+state.htsRelease.slice(0,4)+"-01-01 前入境请复核上一年度税表。";
    const periodWarning = rules.find(rule=>rule.ustrReview);
    const pendingProduct = rules.find(rule=>rule.ustrProductCondition?.available && !rule.exclusionApplies);
    if (excludedRules.length || pendingProduct) {
      const heading = (excludedRules[0] || pendingProduct).exemptionCode;
      const {reminder,issue} = reviewUstrPeriod(state.review,Date.now(),heading);
      if (reminder) els.surchargeBreakdown.textContent += " · 301 排除" + reminder;
      if (issue) els.surchargeBreakdown.textContent += " · " + issue +
        (!state.review ? "，按已读取的第 99 章原文估算，请复核最新公告" : "，请核对最新公告");
    }
    if (periodWarning) els.surchargeBreakdown.textContent += " · " + periodWarning.exemptionCode +
      " " + periodWarning.ustrReview + "保留基础加征项。";
    if (excludedSummary) {
      els.surchargeBreakdown.textContent += `；${excludedSummary}`;
    }
    if (pendingProduct) {
      els.surchargeBreakdown.textContent += " · "+pendingProduct.ustrProductCondition.rateText+
        " 的产品排除条件待确认，确认符合后小计和税金会同步重算";
    }
    state.dutyPending = false;
    els.additionalRate.value = String(roundRate(additionalRate));
    els.calcMessage.textContent = rateSummaries.length
      ? `${state.baseRateMessage} 已带入附加税项 ${rateSummaries.join("，")}；请确认原产国、豁免和适用条件。`
      : excludedRules.length
        ? `${state.baseRateMessage} ${excludedSummary}。`
        : `${state.baseRateMessage} 已列出附加税项，但未自动识别出可计算的百分比。`;
    finishProduct(row, adCvdItems, rules);
    calculate();
  } catch (error) {
    if (requestId !== state.additionalDutyRequestId) {
      return;
    }
    state.dutyPending = false;
    state.dutyError = true;
    els.additionalDutyList.innerHTML = `<div class="empty-mini">附加税项读取失败：${escapeHtml(error.message)}</div>`;
    els.surchargeRate.textContent = "--";
    els.surchargeBreakdown.textContent = "附加税项读取失败；不含普通关税及 MPF/HMF";
    els.restrictionList.innerHTML = `<div class="restriction-empty">附加税项读取失败：${escapeHtml(error.message)}</div>`;
    els.calcMessage.textContent = `${state.baseRateMessage} 附加税项读取失败。`;
    state.additionalDutyBreakdown = [];
    finishProduct(row, adCvdItems, rules);
    calculate();
  }
}

async function loadCottonAssessment(row) {
  const requestId = ++state.cottonAssessmentRequestId;
  resetCottonAssessment("正在检查 eCFR 棉费表...");

  try {
    const data = await api(`/api/cotton-assessment?hts=${encodeURIComponent(row.htsno)}`);
    if (requestId !== state.cottonAssessmentRequestId) {
      return;
    }

    const match = data.value?.[0];
    if (match) {
      state.cottonAssessment = match;
      els.cottonFeeEnabled.checked = true;
      els.cottonFeeRate.value = formatDecimal(match.usdPerKg, 6);
      els.assessmentNotice.textContent =
        `棉费命中 ${match.hts || row.htsno}：${formatDecimal(match.centsPerKg, 4)} cents/kg，已折算为 $${formatDecimal(match.usdPerKg, 6)}/kg；请输入计费重量。`;
      calculate();
      return;
    }

    const potential = isPotentialCotton(row);
    els.assessmentNotice.textContent = potential
      ? "商品可能含棉但未精确命中 eCFR 棉费表；请按 HTS、材质和净重手动确认棉费或其他商品性费用。"
      : "未命中棉费表。类似专项费用还包括 Beef、Pork、Honey、Sugar、Potato、Mushroom、Watermelon、AD/CVD、消费税等。";
    calculate();
  } catch (error) {
    if (requestId !== state.cottonAssessmentRequestId) {
      return;
    }
    state.cottonError = "棉费表读取失败，请核实专项税费。";
    els.assessmentNotice.textContent = `棉费表读取失败：${error.message}。可手动录入棉费或其他专项费用。`;
    calculate();
  }
}

function resetCottonAssessment(message) {
  state.cottonError = "";
  state.cottonAssessment = null;
  els.cottonFeeEnabled.checked = false;
  els.cottonFeeRate.value = "0";
  els.assessmentNotice.textContent = message;
  calculate();
}

function isPotentialCotton(row) {
  const hts = normalizeHtsCode(row.htsno);
  const description = `${row.description || ""} ${row.descriptionZh || ""}`.toLowerCase();
  return /^52/.test(hts) || /cotton|棉/.test(description);
}

function updateFeeRuleMatches(row, options = {}) {
  const previous = options.preserveManualValues ? state.manualAssessments : {};
  state.feeMatches = matchFeeRules(row, {
    transportMode: state.transportMode,
    clearanceMode: state.clearanceMode
  });
  state.manualAssessments = buildManualAssessmentState(state.feeMatches, previous);
  renderFeeRulePanels();
}

function renderFeeRulePanels() {
  renderFeeMatchPanel();
  renderManualAssessmentPanel();
}

function renderFeeMatchPanel() {
  if (!els.feeMatchPanel || !els.feeMatchList) {
    return;
  }

  const matches = state.feeMatches || [];
  els.feeMatchPanel.classList.toggle("hidden", matches.length === 0);
  els.feeMatchList.innerHTML = matches
    .map((match) => {
      const status = getFeeMatchStatus(match);
      return `
        <div class="fee-match-item ${escapeHtml(match.implementation)}">
          <div>
            <strong>${escapeHtml(match.sequence)}. ${escapeHtml(match.nameZh)}</strong>
            <small>${escapeHtml(match.code)} · ${escapeHtml(match.nameEn)}</small>
            <small>${escapeHtml(match.note || "")}</small>
          </div>
          <span title="${escapeHtml(match.matchedBy || "")}">${escapeHtml(status)}</span>
        </div>
      `;
    })
    .join("");
}

function getFeeMatchStatus(match) {
  if (match.implementation === "managed") {
    return "已接入";
  }
  if (isManualAssessmentMatch(match)) {
    return "待录入";
  }
  return "需复核";
}

function renderManualAssessmentPanel() {
  if (!els.manualAssessmentPanel || !els.manualAssessmentList) {
    return;
  }

  const entries = Object.values(state.manualAssessments || {});
  els.manualAssessmentPanel.classList.toggle("hidden", entries.length === 0);
  els.manualAssessmentList.innerHTML = entries
    .map((entry) => renderManualAssessmentInput(entry))
    .join("");
}

function renderManualAssessmentInput(entry) {
  const match = entry.match;
  if (match.calculation?.type === "manual-amount") {
    return `
      <div class="manual-assessment-row" data-fee-id="${escapeHtml(match.id)}">
        <label class="check-row">
          <input type="checkbox" data-fee-field="enabled" ${entry.enabled ? "checked" : ""} />
          ${escapeHtml(match.nameZh)}
        </label>
        <label>
          固定金额 USD
          <input type="number" min="0" step="0.01" value="${escapeHtml(entry.amount || "")}" data-fee-field="amount" placeholder="0.00" />
        </label>
        <small>${escapeHtml(match.code)} · ${escapeHtml(match.note || "")}</small>
      </div>
    `;
  }

  return `
    <div class="manual-assessment-row" data-fee-id="${escapeHtml(match.id)}">
      <label class="check-row">
        <input type="checkbox" data-fee-field="enabled" ${entry.enabled ? "checked" : ""} />
        ${escapeHtml(match.nameZh)}
      </label>
      <label>
        费率 USD/${escapeHtml(match.calculation?.unit || "unit")}
        <input type="number" min="0" step="0.000001" value="${escapeHtml(entry.rate || "")}" data-fee-field="rate" placeholder="0" />
      </label>
      <label>
        数量 ${escapeHtml(match.calculation?.unit || "unit")}
        <input type="number" min="0" step="0.001" value="${escapeHtml(entry.quantity || "")}" data-fee-field="quantity" placeholder="0" />
      </label>
      <small>${escapeHtml(match.code)} · ${escapeHtml(formatFeeInputLabel(match))} · ${escapeHtml(match.note || "")}</small>
    </div>
  `;
}

function handleManualAssessmentInput(event) {
  const field = event.target?.dataset?.feeField;
  const row = event.target?.closest?.("[data-fee-id]");
  if (!field || !row) {
    return;
  }

  const entry = state.manualAssessments[row.dataset.feeId];
  if (!entry) {
    return;
  }

  if (field === "enabled") {
    entry.enabled = event.target.checked;
  } else {
    entry[field] = event.target.value;
  }
  calculate();
}

function renderAdditionalDutyItem(item, parsed, rule, applied) {
  const displayCode = item.htsno || rule.code || "Chapter 99";
  const isSection232ZeroRate = rule.source === "section232" && parsed.auto && parsed.rate === 0;
  const hasPossibleExemption = Boolean(rule.possibleExemptions?.length);
  const rateLabel = rule.exempt
    ? parsed.auto && parsed.rate > 0
      ? `${formatRateNumber(parsed.rate)}% 已豁免`
      : "豁免"
    : rule.exclusionApplies
    ? parsed.auto && parsed.rate > 0
      ? `${formatRateNumber(parsed.rate)}% 不计入`
      : "已排除"
    : parsed.auto && parsed.rate > 0
    ? `+${formatRateNumber(parsed.rate)}%${hasPossibleExemption ? "（有豁免）" : ""}`
    : isSection232ZeroRate
    ? "0% 条件免加征"
    : "需人工确认";
  const applyLabel = rule.exempt
    ? "豁免，未计入估算"
    : rule.exclusionApplies
      ? "已排除，未计入估算"
    : isSection232ZeroRate && rule.choiceSelected
      ? "已选择0%条件分支"
      : applied
        ? hasPossibleExemption ? "已计入估算，存在待核排除" : "已计入估算"
        : "未自动计入";
  const englishLine = rule.summaryZh ? "" : `<p class="en-line">${escapeHtml(item.description || "--")}</p>`;
  const exemptionBasis = (rule.exempt || rule.exclusionApplies) && rule.exemptionCode
    ? `<small class="additional-duty-exemption-basis"><strong>排除依据：</strong>${escapeHtml(rule.exemptionCode)}${rule.exemptionMatchedHts ? ` · 命中 HTS ${escapeHtml(rule.exemptionMatchedHts)}` : ""}</small>`
    : "";
  return `
    <div class="additional-duty-item ${applied ? "applied" : "not-applied"}${rule.exclusionApplies ? " excluded" : ""}">
      <div>
        <strong>${escapeHtml(rule.label)} <span>${escapeHtml(displayCode)}</span></strong>
        <p class="zh-line">${escapeHtml(rule.summaryZh || item.descriptionZh || item.description || "暂无中文释义")}</p>
        ${englishLine}
        ${exemptionBasis}
        <small>General: ${escapeHtml(item.general || "--")}</small>
        <small>${escapeHtml(rule.note)} ${escapeHtml(applyLabel)}</small>
      </div>
      <span class="rate-pill">${escapeHtml(rateLabel)}</span>
    </div>
  `;
}

function renderRestrictionItem(item, parsed, rule, applied) {
  const isSection232Miss = rule.source === "section232" && !/^99\d{2}\.\d{2}\.\d{2}$/.test(rule.code || "");
  const displayCode = item.htsno || rule.code || "Chapter 99";
  const pending232 = isSection232Miss && transferAlerts(state.selected?.htsno, state.syncSources).some(r=>r.id==="section232");
  const code = isSection232Miss ? (pending232 ? "换号待核" : "未命中") : compactChapter99Code(displayCode);
  const isSection232ZeroRate = rule.source === "section232" && parsed.auto && parsed.rate === 0;
  const selectedZeroRateChoice = isSection232ZeroRate && Boolean(rule.choiceSelected);
  const hasPossibleExemption = Boolean(rule.possibleExemptions?.length);
  const rateLabel = rule.exempt
    ? parsed.auto && parsed.rate > 0
      ? `${formatRateNumber(parsed.rate)}%`
      : "豁免"
    : rule.exclusionApplies
    ? parsed.auto && parsed.rate > 0
      ? `${formatRateNumber(parsed.rate)}% 不计入`
      : "已排除"
    : isSection232Miss
    ? (pending232 ? "暂未计入" : "未计入")
    : parsed.auto && parsed.rate > 0
    ? `${formatRateNumber(parsed.rate)}%${hasPossibleExemption ? "（有豁免）" : ""}`
    : isSection232ZeroRate
    ? "0%"
    : "需判断";
  const isChoiceOption = Boolean(rule.choiceGroup);
  const choiceSelected = isChoiceOption ? Boolean(rule.choiceSelected) : false;
  const status = rule.exempt
    ? choiceSelected
      ? "已选择·另有排除"
      : "已豁免"
    : rule.exclusionApplies
    ? "已排除"
    : isChoiceOption
    ? choiceSelected && applied
      ? "当前计入"
      : selectedZeroRateChoice
        ? "当前选择"
      : choiceSelected
        ? "已选择·未计入"
        : "备选未计入"
    : rule.exemptionStatus || (applied ? "需复核" : "需确认");
  const title = `${rule.note || "需按申报条件复核"} ${applied ? "已计入估算。" : "未自动计入估算。"}`;
  const materialBadge = rule.material?.shortLabel
    ? `<em class="material-badge">${escapeHtml(rule.material.shortLabel)}</em>`
    : "";
  const exemptionDetails = renderExemptionDetails(rule);
  const exemptionSummary = (rule.exempt || rule.exclusionApplies) && rule.exemptionCode
    ? `
      <div class="restriction-exemption-summary">
        <span><strong>排除依据</strong> ${escapeHtml(compactChapter99Code(rule.exemptionCode))}</span>
        ${rule.exemptionMatchedHts ? `<span><strong>命中 HTS</strong> ${escapeHtml(rule.exemptionMatchedHts)}</span>` : ""}
        <b>本项不计入</b>
      </div>
    `
    : "";
  const choiceControl = isChoiceOption
    ? `<input class="restriction-choice-radio" type="radio" name="vehicle-remedy-choice" value="${escapeHtml(rule.choiceValue || rule.code || "")}" data-vehicle-duty-choice ${choiceSelected ? "checked" : ""} aria-label="选择${escapeHtml(rule.label || "该税项")}">`
    : "";

  return `
    <div class="restriction-item ${applied ? "applied" : "not-applied"}${rule.exclusionApplies ? " excluded" : ""}${isChoiceOption ? " choice-option" : ""}">
        ${choiceControl}
      <div class="restriction-main">
        <strong>${escapeHtml(rule.label)}${rule.exempt || rule.exclusionApplies || hasPossibleExemption ? "（征税依据）" : ""}:</strong>
        ${materialBadge}
        <span>${escapeHtml(code)}</span>
        <b>${escapeHtml(rateLabel)}</b>
      </div>
      <div class="restriction-status">
        <span>${escapeHtml(status)}</span>
        <button class="help-dot" type="button" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">?</button>
      </div>
      ${exemptionSummary}
      ${renderUstrProductCondition(rule)}
      ${exemptionDetails}
    </div>
  `;
}

function renderRestrictionGroups(items) {
  const emittedGroups = new Set();
  const rendered = [];

  for (const item of items) {
    const group = item.rule.choiceGroup || "";
    if (!group) {
      rendered.push(item.html);
      continue;
    }
    if (emittedGroups.has(group)) {
      continue;
    }

    emittedGroups.add(group);
    const options = items
      .filter((candidate) => candidate.rule.choiceGroup === group)
      .sort((a, b) => (a.rule.choiceRank || 0) - (b.rule.choiceRank || 0));
    rendered.push(renderRestrictionChoiceGroup(options));
  }

  return rendered;
}

function renderRestrictionChoiceGroup(options) {
  const selected = options.find((option) => option.rule.choiceSelected);
  const selectedCode = selected?.rule.code || "";
  const selectedRate = selected?.rule.rate == null ? "" : `${formatRateNumber(selected.rule.rate)}%`;
  const selectedIsZeroRate = selected?.rule.source === "section232" && Number(selected.rule.rate) === 0;
  const selectedLabel = selected
    ? `${selected.rule.label} ${compactChapter99Code(selectedCode)} ${selectedRate}`.trim()
    : "尚未选择";
  const summary = selected?.rule.choiceValue === NON_VEHICLE_DUTY_CHOICE
    ? selected.applied
      ? `当前按非车辆零部件用途计入 ${selectedLabel}；车辆232候选项不计入。`
      : `当前选择非车辆零部件用途，但 ${selectedLabel} 另有排除规则，暂不计入。`
    : selectedIsZeroRate
      ? `当前选择 ${selectedLabel}，该分支为232条件免加征，估算不计入额外税率。`
    : selected
      ? `当前按实际车型计入 ${selectedLabel}；新301强迫劳动税由 9903.05.90 排除。`
      : "当前未自动计入候选项，请按商品实际用途选择。";
  const choiceLabel = formatChoiceCount(options.length);
  const help = "新301强迫劳动税与车辆零部件 Section 232 税项按商品用途、车型或USMCA资格择一；9903.94.06 为条件免加征分支，选择车辆232时 9903.05.90 会排除新301税项。";

  return `
    <div class="restriction-choice-group" role="radiogroup" aria-label="新301与车辆零配件232税项择一">
      <div class="restriction-choice-heading">
        <span>
          <strong>${escapeHtml(choiceLabel)}</strong>
          <small>按商品实际用途选择一项，税金会同步重算</small>
        </span>
        <button class="help-dot" type="button" title="${escapeHtml(help)}" aria-label="${escapeHtml(help)}">?</button>
      </div>
      <div class="restriction-choice-options">
        ${options.map((option) => option.html).join("")}
      </div>
      <p class="restriction-choice-summary">${escapeHtml(summary)} 不重复加征。</p>
    </div>
  `;
}

function formatChoiceCount(count) {
  return ({ 2: "二选一", 3: "三选一", 4: "四选一" })[count] || `${count}选一`;
}

function handleVehicleDutyChoiceChange(event) {
  const input = event.target.closest("[data-vehicle-duty-choice]");
  if (!input || !state.selected) {
    return;
  }
  state.vehicleDutySelections.set(rowKey(state.selected), input.value);
  loadAdditionalDuties(state.selected);
}

async function handleUstrProductConditionChange(event) {
  const input = event.target.closest("[data-ustr-product-condition]");
  const row = state.selected;
  const condition = conditionalExclusionFor(row?.htsno);
  if (!input || input.disabled || !condition || state.origin !== "CN" ||
      input.dataset.ustrProductCondition !== condition.conditionKey) return;
  state.ustrProductConfirmations.set(rowKey(row), { [condition.conditionKey]: input.checked === true });
  renderRows(state.visibleRows);
  await loadAdditionalDuties(row);
}

function renderUstrProductCondition(rule) {
  const condition = rule.ustrProductCondition;
  if (!condition) {
    return "";
  }
  return `
    <div class="ustr-product-condition">
      <label>
        <input type="checkbox" data-ustr-product-condition="${escapeHtml(condition.key)}" ${condition.confirmed ? "checked" : ""} ${condition.available ? "" : "disabled"}>
        <span>${escapeHtml(condition.label)}</span>
      </label>
      <small>${escapeHtml(condition.message)}</small>
    </div>
  `;
}

function renderExemptionDetails(rule) {
  const possible = rule.possibleExemptions || [];
  const hasExactExclusion = rule.exempt || rule.exclusionApplies;
  if (rule.ustrReview) return '<p class="estimate-notice">' + escapeHtml(rule.summaryZh) + '</p>';
  if (!hasExactExclusion && !possible.length) {
    return "";
  }

  const heading = rule.exemptionHeading || (rule.exempt
    ? `${rule.exemptionCode} 排除条款详情`
    : rule.exclusionApplies
    ? `${rule.exemptionCode} 已排除本项加征`
    : `${possible.length} 项可能排除规则待核`);
  const exactItem = hasExactExclusion
    ? `
      <li>
        <strong>${escapeHtml(rule.exemptionCode)}</strong>
        <span>${escapeHtml(rule.summaryZh || "")}</span>
        <small>${escapeHtml(rule.note || "")}</small>
      </li>
    `
    : "";
  const possibleItems = (hasExactExclusion ? [] : possible)
    .map((item) => `
      <li>
        <strong>${escapeHtml(item.code)} ${escapeHtml(item.titleZh || "")}</strong>
        <span>${escapeHtml(item.summaryZh || "")}</span>
        <small>${escapeHtml([item.conditionZh, `截止日：${item.expiryLabel}`].filter(Boolean).join("；"))}</small>
      </li>
    `)
    .join("");
  const sources = rule.exemptionSources?.length
    ? rule.exemptionSources
    : rule.exemptionSourceUrl ? [{ label: "打开官方说明", url: rule.exemptionSourceUrl }] : [];
  const sourceLink = sources.map((source) =>
    `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.label)}</a>`
  ).join(" · ");
  const possibleNotice = !hasExactExclusion && rule.code === "9903.05.31"
    ? "<p>以下仅为 12.5% 新301税项的条件提示，尚未确认适用；与原 301 产品排除分别判断。商品内部含芯片，不等于符合半导体排除。</p>"
    : "";

  return `
    <details class="forced-labor-exemption-detail">
      <summary>${escapeHtml(heading)}</summary>
      ${possibleNotice}
      <ul>${exactItem}${possibleItems}</ul>
      ${sourceLink}
    </details>
  `;
}

async function attachClassificationPaths(rows, force = false) {
  if (!rows.length || rows.every((row) => Array.isArray(row.classificationPath))) {
    return rows;
  }

  try {
    const index = await loadStaticData("hts-search-index.json", force);
    const candidates = buildStaticSearchCandidates(index.value || []);
    const byKey = new Map(candidates.map((candidate) => [
      classificationRowKey(candidate.row),
      candidate.row.classificationPath || []
    ]));
    return rows.map((row) => ({
      ...row,
      classificationPath: byKey.get(classificationRowKey(row)) || []
    }));
  } catch {
    return rows.map((row) => ({ ...row, classificationPath: [] }));
  }
}

function classificationRowKey(row) {
  return `${normalizeStaticHtsDigits(row?.htsno)}|${String(row?.description || "").trim().toLowerCase()}`;
}

function renderDepositReview(review, company = "", productView = false, query = "") {
  const alert = caseAlert(review,query,company);
  if (alert || review.paused) return '<div class="deposit-review cbp-warning"><b>保证金率暂停展示</b><br>' +
    escapeHtml(alert || review.paused) + (review.watch ? '<br>原消息 '+escapeHtml(review.watch.message)+
    ' · 上次通过 '+escapeHtml(cbpTime(review.watch.verifiedAt)) : '') + '　' + cbpSearch() + '</div>';
  const table = tableFor(review), cbp = instructionFor(review);
  const scope = scopeRulingFor(review);
  const scopeLink = scope ? '<div class="deposit-instruction"><a target="_blank" rel="noopener noreferrer" ' +
    'href="https://trade.cbp.dhs.gov/ace/adcvd/service-messages/messages/public/getMsgBody/'+scope.imn+
    '">CBP '+scope.number+' 范围裁定 ↗</a> · '+scope.sent+
    '<p>微通道换热器涉及铝型材双反范围裁定。请按入境日核查暂停清算和适用指令。墨西哥组装另有案号，勿直接套用下列中国案号或比例。</p></div>' : "";
  if (scope && scope.number===query.replaceAll(".",""))
    return '<div class="deposit-review">'+scopeLink+'按范围裁定检索时不展示企业保证金率。</div>';
  const subcase = subcaseNumber(query);
  const expanded = !!(company || subcase || cbp?.number===query);
  const evidence = cbp ? '<div class="deposit-instruction"><a target="_blank" rel="noopener noreferrer" ' +
    'href="https://trade.cbp.dhs.gov/ace/adcvd/service-messages/messages/public/getMsgBody/' + cbp.imn +
    '">CBP ' + cbp.number + ' 原文 ↗</a> · ' + (cbp.stopped ? "停止暂停清算" : cbp.superseded ? "修正前指令" : "保证金指令") +
    '<div>发布 ' + cbp.sent + '　指令标注生效日 ' + cbp.effective + '</div>' +
    '<div>上次通过 ' + escapeHtml(cbpTime(review.watch?.verifiedAt)) + '　' + cbpSearch() + '</div>' +
    (review.watch?.reason ? '<b class="deposit-caution">' + escapeHtml(review.watch.reason) + '</b>' : "") + '</div>' : "";
  if (cbp?.stopped) return '<div class="deposit-review">' + evidence +
    '<p class="deposit-caution">' + depositContext(review.id) + '</p></div>';
  if (!table) return '<small class="adcvd-scope case-review">' +
    escapeHtml(review.paused || "公告版本待核") + '，暂停展示保证金率。' + cbpSearch() + '</small>';
  const ad = review.id.startsWith("A-");
  const stage = depositStage(table,ad);
  const perKg = table.rows[0].usdPerKg != null;
  const order = table.followUp && table.stage==="final" ? (ad ? "反倾销令" : "反补贴令") : "";
  const link = (doc,label) => '<a target="_blank" rel="noopener noreferrer" href="https://www.govinfo.gov/content/pkg/FR-' +
    doc.date + '/html/' + doc.number + '.htm">' + doc.date + ' ' + label + ' ↗</a>';
  const named = companyRows(review,company,subcase);
  const candidates = named.length ? named.length + (perKg ? " 条出口商记录" :
    ad && named.every(row=>row.producer && row.exporter) ? " 组产销关系" : " 条企业记录") :
    (ad ? "中国统一实体条款" : "其他企业条款");
  const line = row => {
    const who = row.group ? '<strong>' + (ad ? "中国统一实体" : "其他企业") + ' · ' + escapeHtml(row.group) + '</strong>' :
      [["producer","生产商"],["exporter","出口商"],["company",row.producerOrExporter ? "生产商或出口商" : "列名企业"]].map(([key,label])=>
        row[key] ? '<div>' + label + '　' + escapeHtml(row[key]) + '</div>' : "").join("");
    const identifier = row.caseId ? '<div class="deposit-subcase">' +
      (row.caseId.endsWith("-000") ? (ad ? "中国统一实体号 " : "其他企业号 ") : "CBP 子案号 ") +
      row.caseId + '</div>' + (row.retired ? '<small>原号 ' + row.retired + ' 已停用</small>' : "") :
      '<small>仅公告列名，CBP 子案号待核</small>';
    const value = (table.fromInstruction ? 'CBP 指令' : '公告') + (perKg ?
      '保证金 ' + row.usdPerKg + ' 美元/公斤' : '保证金率 ' + row.percent + '%');
    return '<li>' + who + identifier + '<div class="deposit-values"><b>' + value + '</b>' +
      (row.margin ? '<span>倾销幅度 ' + row.margin + '%</span>' : '') + '</div>' +
      (row.appendix ? '<small>' + (row.appendix==="II" ? '附录 II · 未单独审查，获单独率' :
        '附录 III · 归入中国统一实体') + '</small>' : '') +
      (row.corrected ? '<small>已按修正初裁更正生产商，自 2026-10-01 追溯适用。</small>' : '') +
      (row.footnote ? '<small>请核对公告脚注 ' + row.footnote + (row.group ? ' 的实体范围。' : ' 的关联企业范围。') + '</small>' : '') +
      (row.adverse ? '<small>公告标注采用不利推定。</small>' : '') + '</li>';
  };
  const group = table.rows.find(row=>row.group);
  const broad = !company && group && (!subcase || subcase===group.caseId)
    ? '<details class="deposit-group"' + (subcase ? " open" : "") + '><summary>' +
    (ad ? "中国统一实体" : "其他企业") + '条款 · 须单独核对</summary><p>未找到企业不能直接套用该比例。</p><ul>' +
    line(group) + '</ul></details>' : '';
  const filter = productView && named.length ? '<label class="deposit-filter">筛选本案企业' +
    '<input type="search" placeholder="输入企业英文名或完整子案号" autocomplete="off" data-deposit-filter="' +
    review.id + '" data-notice="' + review.number + '"></label>' +
    '<p role="status" class="deposit-missing" hidden>本表未找到列名企业。请核对英文名及 CBP 指令，不能据此判断免税或直接套用其他企业率。</p>' : "";
  const list = named.length ? '<ul class="deposit-companies" tabindex="0" aria-label="保证金企业记录">' +
    named.map(line).join("") + '</ul>' : "";
  const stale = Date.now() - Date.parse(review.through + "T23:59:59Z") > 2 * 86400000;
  return '<details class="deposit-review"' + (expanded ? " open" : "") + '><summary>保证金公告 · ' + stage +
    (table.amendment ? "及修正" : order ? "及" + order : "") + ' · ' + candidates + '</summary>' +
    '<p>公告检索截至 ' + escapeHtml(review.through) + (stale ? '，快照较旧' : '') + '。仅供查证，未自动计税。</p>' +
    evidence + scopeLink + '<p>' + depositContext(review.id) + '</p>' +
    (expanded ? list : "") +
    '<p>' + link(table.source,stage) + (table.amendment ? '　' + link(table.amendment,"修正初裁") : "") +
    (table.followUp ? "　" + link(table.followUp,order || "后续公告") : "") +
    '</p><p class="deposit-caution">' +
    (perKg ? '请按计费重量试算，勿将每公斤金额填入百分比。' :
      ad ? '请同时核对生产商与出口商，勿将倾销幅度当作保证金率。' : '请核对列名主体及关联企业。') +
    '实际适用以商品范围、入境日及 CBP 指令为准。</p>' +
    filter + (expanded ? "" : list) + broad + '</details>';
}

function renderCaseGuidance(guide, id, repeated) {
  const link = (url,name)=>'<a target="_blank" rel="noopener noreferrer" href="'+escapeHtml(url)+'">'+escapeHtml(name)+' ↗</a>';
  const links = [caseLink(id)];
  if (/^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-\d{4}-\d{2}-\d{2}\/html\/\d{4}-\d+\.htm$/.test(guide.url))
    links.push(link(guide.url,"联邦公报 "+guide.date));
  if (guide.report==="https://www.usitc.gov/publications/701_731/pub5298.pdf#page=93")
    links.push(link(guide.report,"USITC 第 93 页"));
  const message = repeated && guide.checkedAt ? "商品条件与上方相同，本案保证金另核。" : guide.text;
  const checked = guide.checkedAt ? " · ITA 核对 "+escapeHtml(String(guide.checkedAt).slice(0,10)) : "";
  return `<small class="adcvd-scope"><strong>${escapeHtml(guide.status)}</strong> · 未自动计税<br>${escapeHtml(message)}<br>${links.join(" · ")}${checked}</small>`;
}

function renderAdCvdRestrictionItem(match, repeated = false) {
  const types = match.orderTypes?.length ? match.orderTypes.join("/") : "AD/CVD";
  const cases = match.caseNumbers?.length ? match.caseNumbers.join(" / ") : "案号待核";
  const product = [match.productZh, match.productEn].filter(Boolean).join(" / ");
  const exclusion = match.evidence === "exclusion";
  const evidence = ({exclusion:"书面范围 · 排除条款",scope:"书面范围提及",exact:"十位税号列名",prefix:"八位子目提示"})[match.evidence];
  const isCanvas = match.caseNumbers?.includes("A-570-899") && match.htsDigits === "3921190000" && !exclusion;
  const matchedHts = match.matchType==="scope-transfer" ? "旧号 " + match.htsCode + " → " + match.matchedHts
    : isCanvas && match.matchType === "broader"
    ? match.htsAliases.map(formatStaticHtsDigits).join(" / ")
    : !isCanvas && match.matchedHts && match.matchedHts !== match.htsCode
    ? `${match.htsCode || "--"} → ${match.matchedHts}`
    : match.matchedHts || match.htsCode || "--";
  const title = [
    product,
    match.htsAliasNote,
    match.guide || evidence || match.notice || isCanvas ? match.reason : "本地整理表提供的候选案号，需复核现行状态。",
    "HTS 仅作清单匹配提示，是否适用以 DOC/CBP scope 及原产国、产品规格为准；税率需按案件现金保证金率另行确认。"
  ].filter(Boolean).join(" ");

  return `
    <div class="restriction-item adcvd-hit">
      <div class="restriction-main">
        <strong>${isCanvas ? "美国对华反倾销" : types==="AD" ? "反倾销" : types==="CVD" ? "反补贴" : "AD/CVD-反倾销反补贴"}</strong>
        <em class="material-badge">${escapeHtml(types)}</em>
        <span>${escapeHtml(matchedHts)}</span>
        <b>${escapeHtml(cases)}</b>
        <small>${escapeHtml(product || "产品范围需复核")}</small>
      </div>
      <div class="restriction-status">
        <span>${exclusion ? "排除条款待核" : "范围待核"}</span>
        <button class="help-dot" type="button" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">?</button>
      </div>
      ${match.notice && /^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-\d{4}-\d{2}-\d{2}\/html\/\d{4}-\d+\.htm$/.test(match.notice.url) ? `<small class="adcvd-scope">
        <a href="${escapeHtml(match.notice.url)}" target="_blank" rel="noopener noreferrer">联邦公报 ↗</a>
        · ${escapeHtml(match.notice.date)} · ${escapeHtml(match.notice.stage)}公告${match.retained ? " · 沿用旧记录" : ""}
        ${/^https:\/\/www\.govinfo\.gov\/content\/pkg\/FR-\d{4}-\d{2}-\d{2}\/html\/\d{4}-\d+\.htm$/.test(match.notice.followUp || "") ?
          ` · <a href="${escapeHtml(match.notice.followUp)}" target="_blank" rel="noopener noreferrer">后续公告 ↗</a>` : ""}
        ${match.matchType==="scope-transfer" ? '<a href="'+escapeHtml(splitGuide(match.htsDigits).url)+'" target="_blank" rel="noopener noreferrer"> USITC 换号表 ↗</a>' : ""}
        <br>${escapeHtml(match.reason)}
      </small>` : ""}
      ${match.guide ? renderCaseGuidance(match.guide,cases,repeated) : match.itaCheckedAt && !isCanvas ? `<small class="adcvd-scope">
        ITA · ${escapeHtml(evidence || "案件记录")}${match.retained ? " · 沿用旧记录" : ""} · ${escapeHtml(String(match.itaCheckedAt).slice(0, 10))}
        <a href="https://beta.trade.gov/adcvd?adcvdcase=${encodeURIComponent(cases)}#${exclusion || match.evidence==="scope" ? "scope" : "hts"}" target="_blank" rel="noopener noreferrer">核对案件原文 ↗</a>
        <br>${escapeHtml(match.reason)}
      </small>` : ""}
      ${!match.guide && !match.itaCheckedAt && !isCanvas && !match.notice ? `<small class="adcvd-scope">
        本地整理表 · ${match.matchType?.startsWith("alias") ? "历史别名线索" : match.matchLength === 10 ? "十位税号" : Number(match.matchLength || match.htsDigits?.length) + " 位前缀"} · ${(match.caseNumbers || []).map(caseLink).join(" / ")} · 需复核现行范围
      </small>` : ""}
      ${!exclusion && match.deposit && match.deposit.id === cases ?
        '<div class="cbp-case" data-cbp-case="'+escapeHtml(cases)+'">'+renderDepositReview(match.deposit,"",true)+'</div>' :
        !exclusion && !isCanvas ? '<small class="adcvd-scope">企业保证金率待核　' + cbpSearch() + '</small>' : ""}
      ${isCanvas ? `<small class="adcvd-scope">
        ${escapeHtml(match.reason)} 仅凭税号不能判定征税，估算未自动计入反倾销税。
        <a href="https://beta.trade.gov/adcvd?adcvdcase=A-570-899" target="_blank" rel="noopener noreferrer">美国商务部案件范围 ↗</a>
        <br>${canvasReference()}　${cbpSearch()}
      </small>` : ""}
    </div>
  `;
}

function applyRate(row) {
  state.piece = pieceRule(row.general);
  els.pieceField.classList.toggle("hidden", !state.piece);
  els.pieceNote.textContent = state.piece ? "普通税另计每件 " + state.piece.cents + " 美分，无需重复填写固定税额。" : "";
  const compound = parseCompoundGeneralDuty(row.general);
  state.compoundGeneralDuty = compound;
  renderCompoundDutyPanel(compound);

  if (compound) {
    els.generalRate.value = "0";
    els.generalRate.readOnly = true;
    state.baseRateMessage = `已从 ${row.htsno} 识别基础复合普通税率（${getCompoundGeneralDutyParts(compound).join("，")}），请按实际构成填写对应价值后计算。`;
    els.calcMessage.textContent = state.baseRateMessage;
    calculate();
    return;
  }

  els.generalRate.readOnly = false;
  const parsed = state.piece ? { auto: true, rate: state.piece.rate } : parsePercentRate(row.general);
  if (parsed.auto) {
    els.generalRate.value = String(parsed.rate);
    state.baseRateMessage = `已从 ${row.htsno} 带入基础 General 税率 ${parsed.rate}%。`;
    els.calcMessage.textContent = state.baseRateMessage;
  } else {
    els.generalRate.value = "0";
    state.baseRateMessage = `${row.htsno} 的基础 General 税率为“${row.general || "--"}”，需要手动确认从价税率或固定税额。`;
    els.calcMessage.textContent = state.baseRateMessage;
  }
  calculate();
}

function renderCompoundDutyPanel(compound) {
  if (!els.compoundDutyPanel) {
    return;
  }

  els.compoundDutyPanel.classList.toggle("hidden", !compound);
  if (!compound) {
    els.compoundDutyFormula.textContent = "--";
    return;
  }

  if (!els.watchQuantity.value) {
    els.watchQuantity.value = "0";
  }
  if (!els.watchCaseValue.value) {
    els.watchCaseValue.value = "0";
  }
  if (!els.watchStrapValue.value) {
    els.watchStrapValue.value = "0";
  }
  if (!els.watchBatteryValue.value) {
    els.watchBatteryValue.value = "0";
  }

  els.compoundDutyFormula.textContent = compound.formula;
  const formulaParts = [
    compound.fixedEach ? `数量 × ${money.format(compound.fixedEach)}` : "",
    compound.caseRate ? `机芯/外壳价值 × ${formatRateNumber(compound.caseRate)}%` : "",
    compound.strapRate ? `表带/表链价值 × ${formatRateNumber(compound.strapRate)}%` : "",
    compound.batteryRate ? `电池价值 × ${formatRateNumber(compound.batteryRate)}%` : ""
  ].filter(Boolean);
  els.compoundDutyNotice.textContent =
    `计算式：${formulaParts.join(" + ")}。各部件价值请按发票、成本拆分或报关资料填写；不含的部件按 0 处理。`;
}

function parseCompoundGeneralDuty(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text || !/%\s*on/i.test(text) || !/(movement|case|strap|band|bracelet|battery)/i.test(text)) {
    return null;
  }

  const centsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:¢|cents?)\s*each/i);
  const dollarsMatch = text.match(/\$\s*(\d+(?:\.\d+)?)\s*each/i);
  const fixedEach = centsMatch
    ? Number(centsMatch[1]) / 100
    : dollarsMatch
    ? Number(dollarsMatch[1])
    : 0;

  const duty = {
    fixedEach,
    caseRate: 0,
    strapRate: 0,
    batteryRate: 0,
    formula: text
  };

  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*%\s*on\s+(?:the\s+)?([^+]+)/gi)) {
    const rate = Number(match[1]);
    const target = match[2].toLowerCase();
    if (target.includes("case") || target.includes("movement")) {
      duty.caseRate = rate;
    }
    if (/strap|band|bracelet/.test(target)) {
      duty.strapRate = rate;
    }
    if (target.includes("battery")) {
      duty.batteryRate = rate;
    }
  }

  return duty.fixedEach || duty.caseRate || duty.strapRate || duty.batteryRate ? duty : null;
}

function parsePercentRate(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text || /^free$/i.test(text)) {
    return { auto: true, rate: 0 };
  }

  const percentMatches = text.match(/(\d+(?:\.\d+)?)\s*%/g) || [];
  const hasSpecific = /¢|cent|\/kg|\/l|\$|each|No\./i.test(text);
  if (percentMatches.length === 1 && !hasSpecific) {
    return { auto: true, rate: Number(percentMatches[0].replace("%", "").trim()) };
  }

  return { auto: false, rate: 0 };
}

function parseAdditionalPercent(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text || /no change/i.test(text)) {
    return { auto: true, rate: 0 };
  }

  const plusMatches = [...text.matchAll(/\+\s*(\d+(?:\.\d+)?)\s*%/g)];
  if (plusMatches.length) {
    return {
      auto: true,
      rate: roundRate(plusMatches.reduce((sum, match) => sum + Number(match[1]), 0))
    };
  }

  const percentMatches = text.match(/(\d+(?:\.\d+)?)\s*%/g) || [];
  if (percentMatches.length === 1 && !/¢|cent|\/kg|\/l|\$|each|No\./i.test(text)) {
    return { auto: true, rate: Number(percentMatches[0].replace("%", "").trim()) };
  }

  return { auto: false, rate: 0 };
}

function roundRate(rate) {
  return Math.round((rate + Number.EPSILON) * 10000) / 10000;
}

function formatRateNumber(rate) {
  const rounded = roundRate(Number(rate) || 0);
  return String(rounded).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function formatDecimal(value, digits = 4) {
  const number = Number(value) || 0;
  return number.toFixed(digits).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function normalizeHtsCode(value) {
  return String(value || "--").replace(/\./g, "");
}

function compactChapter99Code(value) {
  return String(value || "--").replace(/\./g, "");
}

function buildCompoundGeneralDutyCalcLines(compound) {
  if (!compound) {
    return [];
  }

  const quantity = readNumber(els.watchQuantity);
  const caseValue = readNumber(els.watchCaseValue);
  const strapValue = readNumber(els.watchStrapValue);
  const batteryValue = readNumber(els.watchBatteryValue);

  return [
    {
      group: "general",
      shortLabel: "件数",
      label: "固定税额",
      displayName: "固定税额：数量",
      rateText: `${money.format(compound.fixedEach)} / No.`,
      amount: quantity * compound.fixedEach,
      active: compound.fixedEach > 0
    },
    {
      group: "general",
      shortLabel: "表壳",
      label: "机芯/外壳价值",
      displayName: "机芯/外壳价值",
      rateText: `${formatRateNumber(compound.caseRate)}%`,
      amount: caseValue * (compound.caseRate / 100),
      active: compound.caseRate > 0
    },
    {
      group: "general",
      shortLabel: "表带",
      label: "表带/表链价值",
      displayName: "表带/表链价值",
      rateText: `${formatRateNumber(compound.strapRate)}%`,
      amount: strapValue * (compound.strapRate / 100),
      active: compound.strapRate > 0
    },
    {
      group: "general",
      shortLabel: "电池",
      label: "电池价值",
      displayName: "电池价值",
      rateText: `${formatRateNumber(compound.batteryRate)}%`,
      amount: batteryValue * (compound.batteryRate / 100),
      active: compound.batteryRate > 0
    }
  ].filter((item) => item.active || item.amount > 0);
}

function buildAdditionalDutyCalcLines(value, additionalRate, specificDuty) {
  const autoItems = (state.additionalDutyBreakdown || [])
    .filter((item) => Number(item.rate) > 0)
    .map((item) => ({ ...item, rate: roundRate(item.rate) }));
  const autoRateTotal = roundRate(autoItems.reduce((sum, item) => sum + item.rate, 0));
  const lines = [];

  if (autoItems.length && autoRateTotal <= additionalRate + 0.0001) {
    for (const item of autoItems) {
      lines.push({
        ...item,
        amount: value * (item.rate / 100),
        rateText: `${formatRateNumber(item.rate)}%`
      });
    }

    const remainderRate = roundRate(additionalRate - autoRateTotal);
    if (remainderRate > 0.0001) {
      lines.push({
        group: "manual",
        shortLabel: "手动",
        label: "手动附加税 / 未拆分",
        code: "",
        rate: remainderRate,
        amount: value * (remainderRate / 100),
        rateText: `${formatRateNumber(remainderRate)}%`
      });
    }
  } else if (additionalRate > 0) {
    lines.push({
      group: "manual",
      shortLabel: "合计",
      label: autoItems.length ? "当前输入附加税合计" : "附加从价税",
      code: "",
      rate: additionalRate,
      amount: value * (additionalRate / 100),
      rateText: `${formatRateNumber(additionalRate)}%`
    });
  }

  if (specificDuty > 0) {
    lines.push({
      group: "specific",
      shortLabel: "固定",
      label: "固定税额",
      code: "",
      rate: null,
      amount: specificDuty,
      rateText: "固定金额"
    });
  }

  return lines;
}

function calculate() {
  if (state.origin !== "CN") return;
  const value = readNumber(els.customsValue);
  const validFees = showFeeReference();
  els.feeHint.textContent = state.adAlert || state.cottonAssessment || state.cottonError ? "有待核项目" : "";
  if ([els.generalRate, els.additionalRate, els.hmfRate, els.specificDuty, els.adCvdRate, els.adWeightKg, els.cvdRate, els.cottonWeightKg, els.cottonFeeRate, els.exciseAmount, els.pgaFeeAmount, els.clearanceFee].some(input => readNumber(input) < 0)) return clearEstimate("金额、数量和费率不能为负数。");
  if (state.dutyPending) return clearEstimate("正在核对附加税项…");
  if (state.dutyError) return clearEstimate("附加税读取失败，无法提供完整估算。请刷新后重试。");
  if (!validFees) return clearEstimate("请在下方核对 499 MPF 设置。");
  if (!(value > 0)) return clearEstimate("请输入大于零的完税价格。");
  els.estimateNotice.textContent = [state.adAlert, state.cottonError, state.cottonAssessment && !readNumber(els.cottonWeightKg)
    ? "已匹配棉费，请填写计费重量。" : ""].filter(Boolean).join(" ");
  const pieces = readNumber(els.pieceCount);
  if (state.piece && (!Number.isSafeInteger(pieces) || pieces < 1)) return clearEstimate("请填写正整数件数，以计入每件普通税。");
  const generalRate = readNumber(els.generalRate);
  const additionalRate = readNumber(els.additionalRate);
  const specificDuty = readNumber(els.specificDuty);
  const clearanceFee = readNumber(els.clearanceFee);
  const cottonWeight = readNumber(els.cottonWeightKg);
  const cottonRate = readNumber(els.cottonFeeRate);
  const adRate = readNumber(els.adCvdRate);
  const cvdRate = readNumber(els.cvdRate);
  const mpfRate = readNumber(els.mpfRate);
  const mpfMin = readNumber(els.mpfMin);
  const mpfMax = readNumber(els.mpfMax);
  const hmfRate = readNumber(els.hmfRate);
  const cottonFee = els.cottonFeeEnabled.checked
    ? cottonWeight * cottonRate
    : 0;
  const adByKg = els.adBasis.value === "kg";
  const adWeight = readNumber(els.adWeightKg);
  if (adByKg && Boolean(adRate) !== Boolean(adWeight))
    return clearEstimate("按重量试算反倾销保证金时，请同时填写每公斤金额和计费重量。");
  const adDeposit = adByKg ? adRate * adWeight : value * (adRate / 100);
  const cvdDeposit = value * (cvdRate / 100);
  const exciseAmount = readNumber(els.exciseAmount);
  const pgaFeeAmount = readNumber(els.pgaFeeAmount);
  const manualAssessmentDetails = calculateManualAssessments(state.manualAssessments);
  const manualUserFeeDetails = manualAssessmentDetails.filter((item) => item.target === "user-fee");
  const manualExciseDetails = manualAssessmentDetails.filter((item) => item.target === "excise");
  const manualCommodityDetails = manualAssessmentDetails.filter((item) => item.target === "commodity");
  const manualUserFeeTotal = manualUserFeeDetails.reduce((sum, item) => sum + item.amount, 0);
  const manualExciseTotal = manualExciseDetails.reduce((sum, item) => sum + item.amount, 0);
  const manualCommodityTotal = manualCommodityDetails.reduce((sum, item) => sum + item.amount, 0);

  const compoundGeneralDutyDetails = buildCompoundGeneralDutyCalcLines(state.compoundGeneralDuty);
  const baseDuty = state.compoundGeneralDuty
    ? compoundGeneralDutyDetails.reduce((sum, item) => sum + item.amount, 0)
    : value * (generalRate / 100) + (state.piece ? state.piece.cents * pieces / 100 : 0);
  const additionalDutyDetails = buildAdditionalDutyCalcLines(value, additionalRate, specificDuty);
  const extraDuty = additionalDutyDetails.length
    ? additionalDutyDetails.reduce((sum, item) => sum + item.amount, 0)
    : value * (additionalRate / 100) + specificDuty;

  let mpf = 0;
  if (els.mpfEnabled.checked) {
    mpf = formalMpfAmount(value, { rate: mpfRate, min: mpfMin, max: mpfMax });
  }

  const hmf = els.hmfEnabled.checked ? Math.round(value * hmfRate) / 100 : 0;
  const feeTotal = mpf + hmf + manualUserFeeTotal;
  const specialAssessmentTotal = cottonFee + adDeposit + cvdDeposit + exciseAmount + manualExciseTotal + pgaFeeAmount + manualCommodityTotal;
  const total = baseDuty + extraDuty + feeTotal + specialAssessmentTotal + clearanceFee;

  els.baseDuty.textContent = money.format(baseDuty);
  els.extraDuty.textContent = money.format(extraDuty);
  renderAdditionalDutySplit(additionalDutyDetails);
  els.fees.textContent = money.format(feeTotal);
  els.specialAssessments.textContent = money.format(specialAssessmentTotal);
  els.clearanceFeeOutput.textContent = money.format(clearanceFee);
  els.totalDuty.textContent = money.format(total);
  renderTaxBreakdown({
    value,
    generalRate,
    compoundGeneralDuty: state.compoundGeneralDuty,
    compoundGeneralDutyDetails,
    additionalRate,
    specificDuty,
    additionalDutyDetails,
    baseDuty,
    extraDuty,
    mpf,
    mpfRate,
    mpfMin,
    mpfMax,
    hmf,
    hmfRate,
    cottonFee,
    cottonWeight,
    cottonRate,
    adDeposit, adRate, adByKg, adWeight,
    cvdDeposit, cvdRate,
    exciseAmount,
    pgaFeeAmount,
    manualUserFeeDetails,
    manualUserFeeTotal,
    manualExciseDetails,
    manualExciseTotal,
    manualCommodityDetails,
    manualCommodityTotal,
    clearanceFee,
    total
  });
}

function renderAdditionalDutySplit(details) {
  if (!els.additionalDutySplit) {
    return;
  }

  const visibleDetails = details.filter((item) => Math.abs(item.amount) > 0.000001);
  els.additionalDutySplit.classList.toggle("hidden", visibleDetails.length === 0);
  els.additionalDutySplit.innerHTML = visibleDetails
    .map((item) => `
      <li>
        <span>${escapeHtml(formatAdditionalDutyName(item))}</span>
        <em>${escapeHtml(item.rateText || "--")}</em>
        <strong>${escapeHtml(money.format(item.amount))}</strong>
      </li>
    `)
    .join("");
}

function formatAdditionalDutyName(item) {
  const code = item.code ? ` ${compactChapter99Code(item.code)}` : "";
  return `${item.shortLabel || item.group || "CH99"} ${item.label || "附加税"}${code}`;
}

function formatTaxChildName(item) {
  return item.displayName || formatAdditionalDutyName(item);
}

function renderTaxBreakdown(calc) {
  const cottonSource = state.cottonAssessment
    ? `eCFR 棉费表命中 ${state.cottonAssessment.hts || state.selected?.htsno || "--"}`
    : "未自动命中时可按报关资料手动录入";
  const lines = [
    {
      title: "进口税",
      subtitle: "General Rate of Duty",
      rate: calc.compoundGeneralDuty
        ? `复合税率：${calc.compoundGeneralDuty.formula}`
        : `适用税率：${formatRateNumber(calc.generalRate)}%${state.piece ? ` + ${state.piece.cents}¢ × ${readNumber(els.pieceCount)} 件` : ""}`,
      amount: calc.baseDuty,
      note: calc.compoundGeneralDuty
        ? "按数量、表壳价值、表带/表链价值和电池价值分项计算。"
        : `计费基础：${money.format(calc.value)}`,
      children: calc.compoundGeneralDutyDetails
    },
    {
      title: "加征",
      subtitle: "Imposing additional taxes",
      rate: `税率：${formatRateNumber(calc.additionalRate)}%${calc.specificDuty ? ` + 固定 ${money.format(calc.specificDuty)}` : ""}`,
      amount: calc.extraDuty,
      note: "301、122、232 等从价附加税自动带入；未识别或条件性税项需人工复核。",
      children: calc.additionalDutyDetails
    },
    {
      title: "商品加工费",
      subtitle: "499-MPF",
      rate: els.mpfEnabled.checked ? `税率：${formatRateNumber(calc.mpfRate)}%` : "未启用",
      amount: calc.mpf,
      note: `当前设置最低 ${money.format(calc.mpfMin)}，最高 ${money.format(calc.mpfMax)}。`
    },
    {
      title: "港口维护费",
      subtitle: "501-HMF",
      rate: els.hmfEnabled.checked ? `税率：${formatRateNumber(calc.hmfRate)}%` : "未启用",
      amount: calc.hmf,
      note: state.transportMode === "ocean" ? "海运默认纳入 HMF 估算。" : "空运通常不纳入 HMF。"
    },
    {
      title: "其他用户费",
      subtitle: "CBP User Fees",
      rate: calc.manualUserFeeTotal ? "已录入" : "未录入",
      amount: calc.manualUserFeeTotal,
      note: "适用于非正式进口费、应税邮件费、人工申报附加费等按申报场景确认的用户费。",
      children: calc.manualUserFeeDetails
    },
    {
      title: "棉费",
      subtitle: "Cotton Import Assessment",
      rate: els.cottonFeeEnabled.checked
        ? `${formatDecimal(calc.cottonWeight, 3)} kg × $${formatDecimal(calc.cottonRate, 6)}/kg`
        : "未启用",
      amount: calc.cottonFee,
      note: cottonSource
    },
    {
      title: "反倾销保证金",
      subtitle: "AD cash deposit",
      rate: calc.adByKg ? formatDecimal(calc.adWeight,3) + " kg × $" + formatDecimal(calc.adRate,4) + "/kg"
        : "手动录入 " + formatRateNumber(calc.adRate) + "%",
      amount: calc.adDeposit,
      note: (calc.adByKg ? "按重量" : "按完税价格") + "试算，请核对生产商、出口商和适用指令。"
    },
    {
      title: "反补贴保证金",
      subtitle: "CVD cash deposit",
      rate: "手动录入 " + formatRateNumber(calc.cvdRate) + "%",
      amount: calc.cvdDeposit,
      note: "按完税价格试算，请核对企业及关联公司范围。"
    },
    {
      title: "消费税/固定税费",
      subtitle: "Excise / Specific fees",
      rate: calc.exciseAmount || calc.manualExciseTotal ? "已录入" : "未录入",
      amount: calc.exciseAmount + calc.manualExciseTotal,
      note: "适用于酒类、烟草、燃油等可能存在独立消费税或固定税费的商品。",
      children: [
        ...(calc.exciseAmount ? [{
          displayName: "手动消费税/固定税费",
          rateText: "固定金额",
          amount: calc.exciseAmount
        }] : []),
        ...(calc.manualExciseDetails || [])
      ]
    },
    {
      title: "PGA/其他商品费",
      subtitle: "PGA / Commodity assessments",
      rate: calc.pgaFeeAmount || calc.manualCommodityTotal ? "已录入" : "未录入",
      amount: calc.pgaFeeAmount + calc.manualCommodityTotal,
      note: "可用于 Beef、Pork、Honey、Sugar、Potato、Mushroom、Watermelon 等商品性评估费。",
      children: [
        ...(calc.pgaFeeAmount ? [{
          displayName: "手动 PGA/其他商品费",
          rateText: "固定金额",
          amount: calc.pgaFeeAmount
        }] : []),
        ...(calc.manualCommodityDetails || [])
      ]
    },
    {
      title: "清关服务费",
      subtitle: "Broker / Service fee",
      rate: calc.clearanceFee ? "固定金额" : "未录入",
      amount: calc.clearanceFee,
      note: "用于内部报价或服务成本估算，不属于 HTS 税率。"
    }
  ];

  els.taxBreakdown.innerHTML = `
    ${lines.filter((line, index) => index < 2 || line.amount || line.children?.length).map(renderTaxLine).join("")}
    <div class="tax-total-line">
      <span>美国进口税费合计预估</span>
      <strong>${money.format(calc.total)}</strong>
    </div>
  `;
}

function renderTaxLine(line) {
  const children = line.children?.length
    ? `
      <ul class="tax-sub-lines">
        ${line.children.map((item) => `
          <li>
            <span>${escapeHtml(formatTaxChildName(item))}</span>
            <em>${escapeHtml(item.rateText || "--")}</em>
            <strong>${escapeHtml(money.format(item.amount))}</strong>
          </li>
        `).join("")}
      </ul>
    `
    : "";

  return `
    <div class="tax-line-item">
      <div>
        <strong>${escapeHtml(line.title)} <span>${escapeHtml(line.subtitle)}</span></strong>
        <small>${escapeHtml(line.rate)}</small>
        <small>${escapeHtml(line.note)}</small>
        ${children}
      </div>
      <p>金额：<strong>${escapeHtml(money.format(line.amount))}</strong></p>
    </div>
  `;
}

function readNumber(input) {
  const number = Number(input?.value || 0);
  return Number.isFinite(number) ? number : 0;
}

async function api(path, options = {}) {
  if (shouldUseStaticApi()) {
    return staticApi(path, options);
  }

  try {
    const response = await fetch(path, {
      headers: { accept: "application/json" },
      ...options
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `请求失败：${response.status}`);
    }
    return data;
  } catch (error) {
    if (!staticRuntime.checkedDynamicApi && canFallbackToStaticApi(path)) {
      staticRuntime.checkedDynamicApi = true;
      staticRuntime.enabled = true;
      return staticApi(path, options);
    }
    throw error;
  }
}

function shouldUseStaticApi() {
  if (staticRuntime.enabled || window.HTS_STATIC_DATA === true) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("static") === "1" || window.location.protocol === "file:" || /\.github\.io$/i.test(window.location.hostname);
}

function canFallbackToStaticApi(path) {
  return String(path || "").startsWith("/api/");
}

async function staticApi(path, options = {}) {
  const url = new URL(path, window.location.origin);
  const pathname = url.pathname;
  const method = String(options.method || "GET").toUpperCase();
  const forceRefresh = method === "POST" || url.searchParams.get("refresh") === "1";

  if (pathname === "/api/status") {
    const manifest = await loadStaticData("manifest.json", forceRefresh);
    return {
      release: manifest.release || {},
      source: "Static data snapshot",
      sourceUrl: "./data/manifest.json",
      fetchedAt: manifest.htsFetchedAt || manifest.sources?.find(source => source.id === "htsStatus")?.state?.detail?.fetchedAt,
      cacheEntries: staticRuntime.cache.size
    };
  }

  if (pathname === "/api/chapters") {
    const manifest = await loadStaticData("manifest.json");
    return { chapters: manifest.chapters || [] };
  }

  if (pathname === "/api/sync/status" || pathname === "/api/sync/refresh") {
    const manifest = forceRefresh && method === "GET"
      ? await fetchStaticFile("manifest.json", true)
      : await loadStaticData("manifest.json", forceRefresh);
    return {
      ok: method === "POST",
      staticMode: true,
      autoSync: true,
      serverTime: manifest.generatedAt,
      release: manifest.release?.name,
      sources: (manifest.sources || []).map(s => ({ ...s, audit: manifest.integrity?.[s.id] }))
    };
  }

  if (pathname === "/api/search") {
    return staticSearch(url.searchParams.get("q") || "", forceRefresh);
  }

  if (pathname === "/api/chapter") {
    const chapter = String(url.searchParams.get("chapter") || "01").padStart(2, "0");
    const data = await loadStaticData(`chapters/${chapter}.json`, forceRefresh);
    const rows = expandChapter91StatisticalRows(data.value || []);
    return { ...data, count: rows.length, value: rows };
  }

  if (pathname === "/api/additional-duties") {
    const codes = [...new Set(String(url.searchParams.get("codes") || "")
      .split(",")
      .map((code) => code.trim())
      .filter(Boolean))];
    const chapter99 = await loadStaticData("chapter99.json", forceRefresh);
    const rows = (chapter99.value || []).filter((row) => codes.includes(row.htsno));
    const rowCodes = new Set(rows.map((row) => row.htsno));
    const policyRules = await loadStaticData("policy-rules.json").catch(() => state.policyRules || fallbackPolicyRules);
    const supplementalRows = getSupplementalChapter99Rows(policyRules);
    rows.push(...supplementalRows.filter((row) => codes.includes(row.htsno) && !rowCodes.has(row.htsno)));
    return { count: rows.length, value: rows };
  }

  if (pathname === "/api/section-232") {
    return staticSection232(url.searchParams.get("hts") || "", url.searchParams.get("general") || "");
  }

  if (pathname === "/api/cotton-assessment") {
    return staticCottonAssessment(url.searchParams.get("hts") || "");
  }

  if (pathname === "/api/adcvd") {
    return staticAdCvd(url.searchParams.get("hts") || "");
  }

  if (pathname === "/api/translate-description") {
    const text = String(url.searchParams.get("text") || "");
    const translations = await loadStaticData("translations.json").catch(() => ({ values: {} }));
    const translation = translations.values?.[text] || "";
    return {
      text,
      translation,
      source: translation ? "verified-static-cache" : "not-reviewed"
    };
  }

  if (pathname === "/api/refresh") {
    staticRuntime.cache.clear();
    const manifest = await loadStaticData("manifest.json", true);
    return {
      ok: true,
      release: manifest.release || {},
      fetchedAt: manifest.generatedAt,
      staticMode: true
    };
  }

  throw new Error(`Static data endpoint is not available: ${pathname}`);
}

async function staticSearch(query, force = false) {
  const originalQuery = String(query || "").trim();
  if ([...originalQuery].length < 2 && !/[\u3400-\u9fff]/.test(originalQuery)) {
    throw new Error("请输入至少 2 个字符");
  }

  const digits = normalizeStaticHtsDigits(originalQuery);
  if (digits.length >= 4) {
    const expansion = await staticSearchByHts(digits, force);
    const hints = expansion.expanded
      ? [
          `已按 ${digits.length} 位父级编码展开`,
          `展示 ${expansion.total} 个完整 10 位 HTS CODE`,
          ...(expansion.truncated ? ["结果较多，当前显示前 300 条"] : [])
        ]
      : [];
    return {
      originalQuery,
      query: originalQuery,
      translated: false,
      hints,
      count: expansion.rows.length,
      value: expansion.rows
    };
  }

  const index = await loadStaticData("hts-search-index.json", force);
  let plan = buildStaticSearchPlan(originalQuery);
  if (hasChineseText(originalQuery) && !plan.aliasMatched) {
    const translatedQuery = await translateSearchQueryInBrowser(originalQuery);
    if (translatedQuery) {
      plan = buildStaticSearchPlan(originalQuery, translatedQuery);
    }
  }
  const ranked = rankHtsSearchCandidates(
    buildStaticSearchCandidates(index.value || []),
    plan,
    { limit: 120 }
  );
  const rows = ranked.map((item) => item.row);
  const exactMatches = rows.filter((row) => row.searchMatch?.tier === "exact").length;
  const highRelevance = rows.filter((row) => row.searchMatch?.tier !== "related").length;
  const relatedCandidates = rows.filter((row) => row.searchMatch?.tier === "related").length;

  return {
    originalQuery,
    query: plan.displayQuery || originalQuery,
    translated: plan.aliasMatched || Boolean(plan.translatedTerms?.length),
    hints: plan.hints || [],
    matchSummary: { exactMatches, highRelevance, relatedCandidates },
    count: rows.length,
    value: rows
  };
}

function buildStaticSearchCandidates(rows) {
  return buildClassificationCandidates(hydrateDescriptionTranslations(expandChapter91StatisticalRows(rows)));
}

function buildStaticSearchPlan(query, translatedQuery = "") {
  return buildChineseSearchPlan(query, { translatedQuery });
}

function scoreStaticSearchRow(candidate, plan) {
  const row = candidate.row;
  const ownHaystack = normalizeSearchText(`${row.htsno || ""} ${candidate.ownText}`);
  const parentHaystack = normalizeSearchText(candidate.parentText || "");
  const descriptionHaystack = normalizeSearchText(candidate.ownText);
  let score = 0;
  let matches = 0;
  let directMatches = 0;

  for (const term of plan.terms) {
    let termScore = scoreStaticSearchTerm(ownHaystack, term);
    if (termScore <= 0 && !staticHasNegativeContext(parentHaystack, term)) {
      termScore = Math.floor(scoreStaticSearchTerm(parentHaystack, term) * 0.35);
    }
    if (termScore > 0) {
      if (staticDescriptionStartsWithTerm(descriptionHaystack, term)) {
        termScore += 60;
      }
      score += termScore;
      matches += 1;
      directMatches += 1;
    } else if (plan.requireAllTerms) {
      return { score: 0, searchMatch: null };
    }
  }

  for (const term of plan.chineseTerms || []) {
    const termScore = scoreStaticSearchTerm(ownHaystack, term) || Math.floor(scoreStaticSearchTerm(parentHaystack, term) * 0.35);
    if (termScore > 0) {
      score += termScore + 15;
      matches += 1;
    }
  }

  const relatedMatches = scoreStaticSearchTerms(candidate, plan.relatedTerms || []);
  const materialMatches = scoreStaticSearchTerms(candidate, plan.materialTerms || []);
  if (relatedMatches.count) {
    score += Math.round(relatedMatches.score * 0.75) + 35;
    matches += relatedMatches.count;
  }
  if (materialMatches.count) {
    score += Math.round(materialMatches.score * 0.5) + 30;
    matches += materialMatches.count;
  }

  if (plan.hasProductMatch && directMatches === 0 && relatedMatches.count === 0) {
    return { score: 0, searchMatch: null };
  }
  if (plan.hasProductMatch && directMatches === 0 && relatedMatches.count > 0 && plan.materialTerms.length && materialMatches.count === 0) {
    return { score: 0, searchMatch: null };
  }
  if (!matches || matches < (plan.minimumMatches || 1)) {
    return { score: 0, searchMatch: null };
  }

  const ownTermMatches = (plan.terms || []).filter((term) => scoreStaticSearchTerm(ownHaystack, term) > 0).length;
  if (ownTermMatches >= 2) {
    score += 45 + ownTermMatches * 15;
  }

  const htsDigits = normalizeStaticHtsDigits(row.htsno);
  if (htsDigits && plan.chapterBoosts.has(htsDigits.slice(0, 2))) {
    score += 80;
  }
  for (const prefix of plan.prefixBoosts || []) {
    if (htsDigits.startsWith(prefix)) {
      score += prefix.length >= 6 ? 260 : prefix.length >= 4 ? 170 : 90;
    }
  }

  const finalScore = score + scoreStaticCodeSpecificity(row, plan) - scoreStaticAccessoryPenalty(row, plan);
  const tier = directMatches > 0 ? "direct" : "related";
  const reasons = [];
  if (plan.productLabels?.length) {
    reasons.push(`品类：${plan.productLabels[0]}`);
  }
  if (materialMatches.count && plan.materialLabels?.length) {
    reasons.push(`材质：${plan.materialLabels[0]}`);
  }
  if (tier === "related") {
    reasons.push("相似用途或归类描述");
  } else if (plan.translatedTerms?.length && !plan.aliasMatched) {
    reasons.push("中文品名自动扩展");
  }
  return {
    score: Math.max(0, finalScore),
    searchMatch: {
      tier,
      reasons: reasons.length ? reasons : ["品名描述匹配"]
    }
  };
}

function scoreStaticSearchTerms(candidate, terms) {
  const ownHaystack = normalizeSearchText(`${candidate.row.htsno || ""} ${candidate.ownText}`);
  const parentHaystack = normalizeSearchText(candidate.parentText || "");
  let score = 0;
  let count = 0;
  for (const term of terms) {
    let termScore = scoreStaticSearchTerm(ownHaystack, term);
    if (termScore <= 0 && !staticHasNegativeContext(parentHaystack, term)) {
      termScore = Math.floor(scoreStaticSearchTerm(parentHaystack, term) * 0.35);
    }
    if (termScore > 0) {
      score += termScore;
      count += 1;
    }
  }
  return { score, count };
}

function scoreStaticAccessoryPenalty(row, plan) {
  const text = normalizeSearchText(`${row.description || ""} ${row.descriptionZh || ""}`);
  const queryTerms = [...(plan.terms || []), ...(plan.chineseTerms || [])].map((term) => normalizeSearchText(term));
  let penalty = 0;

  if (queryTerms.some((term) => term === "mango" || term === "mangoes" || term === "芒果") && /\bmangosteens?\b/.test(text)) {
    penalty += 260;
  }
  if (queryTerms.some((term) => term.includes("christmas tree") || term === "圣诞树") && /\bartificial\b/.test(text)) {
    penalty += 260;
  }

  const watchQuery = (plan.prefixBoosts || []).some((prefix) => ["9101", "9102", "9103", "9105"].includes(prefix));
  if (watchQuery && /^straps,\s*bands\s+or\s+bracelets\s+entered\s+with\s+watches/.test(text)) {
    penalty += 220;
  }
  const apparelQuery = queryTerms.some((term) =>
    ["apparel", "clothing", "garment", "garments", "wearing apparel", "服饰", "服装", "衣服", "衣物", "成衣"].includes(term)
  );
  if (apparelQuery && /^garments\s+described\s+in\s+heading\b/.test(text)) {
    penalty += 180;
  }
  return penalty;
}

function staticHasNegativeContext(haystack, term) {
  const normalized = String(term || "").toLowerCase().trim();
  if (!normalized || hasChineseText(normalized)) {
    return false;
  }
  const pattern = escapeRegExpForSearch(normalized).replace(/\s+/g, "\\s+");
  return new RegExp(`\\b(?:except|excluding|exclude|other\\s+than|not)\\b[^.;:]{0,90}${pattern}`, "i").test(haystack);
}

function scoreStaticCodeSpecificity(row, plan = {}) {
  const digits = normalizeStaticHtsDigits(row.htsno);
  let score = 0;

  if (digits.length >= 10) {
    score += 120;
  } else if (digits.length >= 8) {
    score += 95;
  } else if (digits.length >= 6) {
    score += 45;
  } else if (digits.length >= 4) {
    score += 5;
  }

  if (String(row.general || "").trim()) {
    score += 30;
  } else {
    score -= 30;
  }

  if (plan.aliasMatched && digits.length < 8) {
    score -= 220;
  } else if (plan.aliasMatched && digits.length < 10) {
    score -= 70;
  }

  if (String(row.description || "").trim().endsWith(":")) {
    score -= 20;
  }

  return score;
}

function staticDescriptionStartsWithTerm(description, term) {
  const normalized = String(term || "").toLowerCase().trim();
  if (!normalized) {
    return false;
  }
  if (hasChineseText(normalized)) {
    return description.startsWith(normalized);
  }
  const pattern = escapeRegExpForSearch(normalized).replace(/\s+/g, "\\s+");
  return new RegExp(`^${pattern}([^a-z0-9]|$)`, "i").test(description);
}

function scoreStaticSearchTerm(haystack, term) {
  const normalized = String(term || "").toLowerCase().trim();
  if (!normalized) {
    return 0;
  }

  if (hasChineseText(normalized)) {
    return haystack.includes(normalized) ? 40 : 0;
  }

  const pattern = escapeRegExpForSearch(normalized).replace(/\s+/g, "\\s+");
  const boundaryPattern = new RegExp(`(^|[^a-z0-9])${pattern}([^a-z0-9]|$)`, "i");
  if (boundaryPattern.test(haystack)) {
    return 20 + Math.min(35, normalized.length);
  }

  return normalized.length >= 4 && haystack.includes(normalized) ? 8 : 0;
}

function escapeRegExpForSearch(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function staticSearchByHts(digits, force = false) {
  const chapter = digits.slice(0, 2);
  const data = await loadStaticData(`chapters/${chapter}.json`, force);
  return expandHtsPrefixRows(expandChapter91StatisticalRows(data.value || []), digits, { limit: 300 });
}

async function staticSection232(hts, generalRateText = "") {
  const [mappings, vehiclePartsMappings] = await Promise.all([
    loadStaticData("section232.json"),
    loadStaticData("section232-vehicle-parts.json").catch(() => ({ lists: [], legacyFallback: true }))
  ]);
  const matches = findStaticSection232Matches(hts, mappings, generalRateText, vehiclePartsMappings);
  return {
    hts,
    count: matches.length,
    source: {
      ...(mappings.source || {
        name: "CBP Section 232 HTS Lists",
        url: mappings.sourceUrl,
        discoveryUrl: mappings.discoveryUrl,
        discoveryStatus: mappings.discoveryStatus,
        fetchedAt: mappings.fetchedAt,
        effectiveNote: mappings.effectiveNote
      }),
      vehiclePartsSources: (vehiclePartsMappings.lists || []).map((list) => ({
        id: list.id,
        name: list.name,
        url: list.url,
        bulletinUrl: list.bulletinUrl,
        fetchedAt: vehiclePartsMappings.generatedAt,
        count: list.count || list.codes?.length || 0
      }))
    },
    value: matches
  };
}

function findStaticSection232Matches(hts, mappings, generalRateText = "", vehiclePartsMappings = {}) {
  const normalized = normalizeStaticHtsDigits(hts);
  const entries = mappings.entries || [];
  const vehicleMatches = buildVehiclePartsSection232Matches(hts, normalized, vehiclePartsMappings);
  const metalCandidates = selectSection232MetalCandidates(hts, entries, generalRateText);
  if (!metalCandidates.length) {
    return vehicleMatches;
  }

  return [...vehicleMatches, ...metalCandidates.map((candidate) => {
    const condition = describeSection232Condition(candidate.entry.chapter99, generalRateText);
    return {
      code: candidate.entry.chapter99,
      htsMatch: candidate.entry.displayHts,
      normalizedMatch: candidate.entry.hts,
      context: candidate.entry.context,
      material: classifyStaticSection232Material(candidate.entry),
      label: condition.label,
      confidence: candidate.entry.hts.length === normalized.length ? "exact" : "prefix",
      rate: candidate.rate,
      autoApply: candidate.autoApply,
      alternatives: metalCandidates.length,
      summaryZh: condition.summary,
      note: condition.note,
      source: candidate.entry.source || "CBP Metals HTS List",
      sourceUrl: candidate.entry.sourceUrl || ""
    };
  })];
}

function buildVehiclePartsSection232Matches(hts, normalized = normalizeStaticHtsDigits(hts), mappings = {}) {
  const lists = mappings.lists || [];
  const matchedLists = new Map(lists
    .filter((list) => (list.codes || []).some((entry) => {
      const code = normalizeStaticHtsDigits(entry.hts || entry.displayHts || entry);
      return code && (normalized.startsWith(code) || code.startsWith(normalized));
    }))
    .map((list) => [list.id, list]));
  const options = lists.length
    ? vehiclePartsSection232Options.filter((option) => matchedLists.has(option.listId))
    : /^8708/.test(normalized || "") ? vehiclePartsSection232Options : [];

  return options.map((option) => {
    const list = matchedLists.get(option.listId);
    const matchingCodes = (list?.codes || [])
      .filter((entry) => {
        const code = normalizeStaticHtsDigits(entry.hts || entry.displayHts || entry);
        return code && (normalized.startsWith(code) || code.startsWith(normalized));
      })
      .sort((a, b) => normalizeStaticHtsDigits(b.hts || b).length - normalizeStaticHtsDigits(a.hts || a).length);
    const matchedCode = matchingCodes[0];
    const displayMatch = matchedCode?.displayHts || matchedCode?.hts || hts;
    const normalizedMatch = normalizeStaticHtsDigits(matchedCode?.hts || matchedCode || normalized);

    return {
      code: option.code,
      htsMatch: displayMatch,
      normalizedMatch,
      context: option.context,
      material: {
        code: option.materialCode,
        label: option.materialLabel,
        shortLabel: option.shortLabel,
        detailLabel: option.materialLabel
      },
      label: option.label,
      confidence: normalizedMatch === normalized ? "exact" : normalized.length >= 6 ? "prefix" : "heading",
      rate: option.rate,
      autoApply: option.autoApply !== false,
      choiceGroup: option.choiceGroup,
      choiceRank: option.choiceRank,
      alternatives: options.length,
      source: list?.name || "USITC Chapter 99",
      sourceUrl: list?.url || "",
      summaryZh: option.rate === 0
        ? `${option.label} ${option.code} 命中 CBP 官方车辆零部件清单 ${displayMatch}，本分支不另加 232 附加税；须按USMCA资格或非乘用车/轻型卡车零件条件复核。`
        : `${option.label} ${option.code} 命中 CBP 官方车辆零部件清单 ${displayMatch}，税率 +${option.rate}%；须按实际适用车型选择。`,
      note: `${option.context} 与其他车辆零部件 232 项按实际申报条件互斥选择；${option.rate === 0 ? "作为 0% 条件免加征候选列示，不默认计入。" : option.autoApply === false ? "作为中重型车辆条件候选列示，不默认计入。" : "当前默认按乘用车/轻型卡车零部件计入估算；非该类车辆应改选相应零税率或中重型车辆条款。"}`
    };
  });
}

function classifyStaticSection232Material(entry) {
  const text = `${entry.context || ""} ${entry.chapter99 || ""}`.toLowerCase();
  if (/^9903\.76\./.test(entry.chapter99 || "") || /wood|timber|lumber|upholstered/i.test(text)) {
    return { code: "wood-products", label: "Wood products", shortLabel: "Wood", detailLabel: /upholstered/i.test(text) ? "Upholstered wooden furniture" : "Wood products" };
  }
  const derivative = /derivative/.test(text);
  if (/copper/.test(text)) {
    return { code: derivative ? "derivative-copper" : "copper", label: "Copper", shortLabel: "Copper", detailLabel: derivative ? "Derivative copper products" : "Copper products" };
  }
  if (/aluminum|aluminium/.test(text)) {
    return { code: derivative ? "derivative-aluminum" : "aluminum", label: "Aluminum", shortLabel: "Aluminum", detailLabel: derivative ? "Derivative aluminum products" : "Aluminum products" };
  }
  if (/steel/.test(text)) {
    return { code: derivative ? "derivative-steel" : "steel", label: "Steel", shortLabel: "Steel", detailLabel: derivative ? "Derivative steel products" : "Steel products" };
  }
  return { code: "metal-unspecified", label: "Metal", shortLabel: "Metal", detailLabel: "Metal products" };
}

function rankStaticSection232Match(entry, baseRate) {
  if (isStaticCountrySpecificSection232(entry)) {
    return -100;
  }
  if (entry.chapter99 === "9903.82.08" && (baseRate == null || baseRate < 10)) return -20;
  if (entry.chapter99 === "9903.82.11" && (baseRate == null || baseRate < 15)) return -20;
  if (entry.chapter99 === "9903.82.07" && baseRate != null && baseRate >= 10) return -20;
  if (entry.chapter99 === "9903.82.10" && baseRate != null && baseRate >= 15) return -20;
  const ranks = new Map([
    ["9903.82.02", 100],
    ["9903.82.09", 95],
    ["9903.82.07", 90],
    ["9903.82.10", 85],
    ["9903.82.06", 80],
    ["9903.82.12", 20],
    ["9903.82.13", 5]
  ]);
  return ranks.get(entry.chapter99) ?? 50;
}

function isStaticCountrySpecificSection232(entry) {
  if (["9903.82.04", "9903.82.05", "9903.85.67", "9903.85.68"].includes(entry.chapter99)) {
    return true;
  }
  const text = `${entry.chapter99} ${entry.context}`.toLowerCase();
  return /united kingdom|european union|japan|russia|russian|argentina|australia|brazil|canada|mexico|general note 3\(b\)/i.test(text);
}

function parseStaticSimplePercent(value) {
  const match = String(value || "").match(/(\d+(?:\.\d+)?)\s*%/);
  return match ? Number(match[1]) : null;
}

async function staticCottonAssessment(hts) {
  const table = await loadStaticData("cotton.json");
  const normalized = normalizeStaticHtsDigits(hts);
  const rows = table.rows || [];
  const exact = rows.find((row) => row.hts === normalized);
  const match = exact || findStaticCottonPrefixMatch(normalized, rows);
  return {
    hts,
    count: match ? 1 : 0,
    source: table.source || { name: "eCFR 7 CFR 1205 Import Assessment Table", fetchedAt: table.fetchedAt },
    value: match ? [match] : []
  };
}

function findStaticCottonPrefixMatch(normalized, rows) {
  const candidates = rows.filter((row) => row.hts.startsWith(normalized) || normalized.startsWith(row.hts));
  if (!candidates.length) {
    return null;
  }
  const distinctRates = new Set(candidates.map((row) => `${row.conversionFactor}|${row.centsPerKg}`));
  if (distinctRates.size !== 1) {
    return null;
  }
  return {
    ...candidates[0],
    hts: normalized,
    matchedHts: candidates[0].hts,
    confidence: "prefix",
    alternatives: candidates.length,
    source: "eCFR 7 CFR 1205"
  };
}

async function staticAdCvd(hts) {
  const [data, ita, cbpStatus] = await Promise.all([loadStaticData("adcvd.json").catch(()=>null),
    loadStaticData("ita-cases.json").catch(()=>null),loadCbpStatus()]);
  const availability = caseSources(data,ita);
  const normalized = normalizeStaticHtsDigits(hts);
  const local = availability.localUnavailable ? [] : withAdCvdScopeUpdates(data.entries)
    .map((entry) => {
      const normalizedEntry = normalizeStaticAdCvdEntry(entry);
      const matchedHtsDigits = getBestStaticAdCvdMatchedDigits(normalized, normalizedEntry);
      return matchedHtsDigits
        ? {
            ...normalizedEntry,
            matchedHts: formatStaticHtsDigits(matchedHtsDigits),
            matchedHtsDigits,
            matchType: getStaticAdCvdMatchType(normalized, normalizedEntry.htsDigits, matchedHtsDigits),
            matchLength: matchedHtsDigits.length
          }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.matchLength - a.matchLength || String(a.productZh || "").localeCompare(String(b.productZh || ""), "zh-CN"))
    .slice(0, normalized.length === 10 ? undefined : 10);
  const matches = addItaCases(normalized, local, availability.itaUnavailable ? null : {...ita,cbpStatus});

  return {
    hts,
    count: matches.length,
    ...availability,
    source: {
      ...(data?.source || {}),
      official: data?.official,
      updatedAt: data?.updatedAt,
      fetchedAt: data?.fetchedAt
    },
    value: matches
  };
}

function normalizeStaticAdCvdEntry(entry) {
  if ((entry.htsAliases || []).length) {
    return entry;
  }
  const rule = adCvdHtsAliasRules.find((item) => item.source === normalizeStaticHtsDigits(entry.htsDigits || entry.htsCode));
  return rule
    ? {
        ...entry,
        htsAliases: rule.aliases,
        htsAliasNote: entry.htsAliasNote || rule.note
      }
    : entry;
}

function getStaticAdCvdComparableDigits(entry) {
  return [
    entry.htsDigits,
    ...(entry.htsAliases || [])
  ].filter(Boolean);
}

function getBestStaticAdCvdMatchedDigits(inputDigits, entry) {
  const matches = getStaticAdCvdComparableDigits(entry)
    .filter((listDigits) => isStaticAdCvdHtsMatch(inputDigits, listDigits))
    .sort((a, b) => b.length - a.length);
  return matches[0] || "";
}

function getStaticAdCvdMatchType(inputDigits, entryDigits, matchedDigits) {
  if (matchedDigits !== entryDigits) {
    return inputDigits === matchedDigits ? "alias-exact" : "alias-prefix";
  }
  if (inputDigits === entryDigits) {
    return "exact";
  }
  return inputDigits.startsWith(entryDigits) ? "prefix" : "broader";
}

function isStaticAdCvdHtsMatch(inputDigits, listDigits) {
  return listDigits.length >= 4 && (inputDigits === listDigits || inputDigits.startsWith(listDigits) || listDigits.startsWith(inputDigits));
}

function normalizeStaticHtsDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function formatStaticHtsDigits(value) {
  const digits = normalizeStaticHtsDigits(value);
  if (digits.length === 10) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}.${digits.slice(8)}`;
  }
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
  }
  if (digits.length === 6) {
    return `${digits.slice(0, 4)}.${digits.slice(4)}`;
  }
  return digits;
}

async function loadStaticData(file, force = false) {
  if (!force && staticRuntime.cache.has(file)) {
    return staticRuntime.cache.get(file);
  }
  // Share concurrent requests, including the three startup reads of the manifest.
  const request = fetchStaticFile(file, force);
  staticRuntime.cache.set(file, request);
  try {
    return await request;
  } catch (error) {
    if (staticRuntime.cache.get(file) === request) staticRuntime.cache.delete(file);
    throw error;
  }
}

async function fetchStaticFile(file, force) {
  const url = new URL("data/" + file, document.baseURI);
  for (let attempt = 0; attempt < 2; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        headers: { accept: "application/json" },
        cache: force || attempt ? "reload" : "no-cache"
      });
    } catch (error) {
      if (attempt || error.name !== "TypeError") throw error;
    }
    if (response?.ok) return response.json();
    if (response && (attempt || ![502,503,504].includes(response.status))) {
      throw new Error("静态数据读取失败 " + file + " · HTTP " + response.status);
    }
    await new Promise(resolve=>setTimeout(resolve,350));
  }
}

function setLoading(isLoading) {
  document.body.classList.toggle("loading", isLoading);
}

function showSearchPrompt(message = "请输入品名或 HTS CODE 查询。") {
  state.rows = [];
  state.visibleRows = [];
  state.selected = null;
  renderDetail(null);
  els.resultTitle.textContent = "商品查询";
  els.resultCount.textContent = "";
  renderSearchGuide([]);
  els.resultsBody.innerHTML = "";
  els.emptyState.textContent = message;
  els.emptyState.classList.remove("hidden");
}

function showMessage(message) {
  state.rows = [];
  state.visibleRows = [];
  state.selected = null;
  renderDetail(null);
  els.resultTitle.textContent = "请求失败";
  els.resultCount.textContent = "";
  renderSearchGuide([]);
  els.resultsBody.innerHTML = "";
  els.emptyState.textContent = message;
  els.emptyState.classList.remove("hidden");
}

function formatTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return "--";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function rowKey(row) {
  return `${row.htsno}|${row.description}|${row.general}`;
}

function englishDescription(row) {
  return String(row.descriptionEn || "").trim() || String(row.description || "").trim();
}

function renderRowDescription(row) {
  const title = productTitle([...(row.classificationPath || []),row],getPreferredDescriptionZh,englishDescription);
  if (!title.chinese) return '<span class="zh-line">英文原文</span>';
  const method = title.context.some(item=>state.descriptionMethods[englishDescription(item)]==="local-glossary")
    ? "local-glossary" : state.descriptionMethods[englishDescription(row)];
  const note = method==="local-glossary" ? "（待复核）" :
    method==="deterministic:chemical-structured" ? "（结构化参考）" : "";
  const preview = title.preview ? `<span class="context-preview">${escapeHtml(title.preview)}</span>` : "";
  return `<span class="zh-line">${escapeHtml(title.title)}${note}</span>${preview}`;
}

function hydrateDescriptionTranslations(rows = []) {
  return rows.map((row) => hydrateDescriptionRow(row));
}

function hydrateDescriptionRow(row = {}) {
  const cached = state.descriptionTranslations.get(englishDescription(row)) || "";
  const descriptionZh = getPreferredDescriptionZh(cached ? { ...row, descriptionZh: cached } : row);
  return {
    ...row,
    descriptionZh,
    classificationPath: Array.isArray(row.classificationPath)
      ? row.classificationPath.map((item) => hydrateDescriptionRow(item))
      : row.classificationPath
  };
}

const clientSearchTranslationStorageKey = "hts-search-translations-v1";

async function translateSearchQueryInBrowser(text) {
  const normalized = String(text || "").trim();
  if (!normalized || !hasChineseText(normalized)) {
    return "";
  }
  try {
    const cache = JSON.parse(localStorage.getItem(clientSearchTranslationStorageKey) || "{}");
    const cached = String(cache[normalized] || "").trim();
    if (cached && !hasChineseText(cached)) {
      return cached;
    }
    const translated = await translateTextWithMyMemory(normalized, "zh-CN|en");
    if (!translated || hasChineseText(translated) || translated.toLowerCase() === normalized.toLowerCase()) {
      return "";
    }
    cache[normalized] = translated;
    const entries = Object.entries(cache).slice(-300);
    localStorage.setItem(clientSearchTranslationStorageKey, JSON.stringify(Object.fromEntries(entries)));
    return translated;
  } catch {
    return "";
  }
}

async function translateTextWithMyMemory(text, langpair) {
  try {
    const params = new URLSearchParams({ q: text, langpair });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(`https://api.mymemory.translated.net/get?${params}`, {
      headers: { accept: "application/json" },
      signal: controller.signal
    }).finally(() => clearTimeout(timeout));
    if (!response.ok) {
      return "";
    }
    const data = await response.json();
    return decodeHtmlText(data.responseData?.translatedText || "").trim();
  } catch {
    return "";
  }
}

function decodeHtmlText(value) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(value || "");
  return textarea.value;
}

function hasChineseText(value) {
  return /[\u3400-\u9fff]/.test(String(value || ""));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
