import { caseSources } from "./public/adcvd-index.js";
import { addItaCases, withAdCvdScopeUpdates } from "./public/adcvd-scope.js";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { chineseSearchCatalog } from "./public/search-catalog.js";
import { buildChineseSearchPlan } from "./public/chinese-search-helper.js";
import { expandChapter91StatisticalRows } from "./public/chapter91-statistical-notes.js";
import { buildClassificationCandidates, expandHtsPrefixRows } from "./public/description-helper.js";
import { rankHtsSearchCandidates } from "./public/search-ranking.js";
import { chapterTitleCatalog } from "./public/chapter-titles.js";
import {
  describeSection232Condition,
  selectSection232MetalCandidates
} from "./public/section232-metal-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";
const HTS_API_BASE = "https://hts.usitc.gov/reststop/";
const SECTION_232_FALLBACK_METALS_LIST_URL =
  "https://content.govdelivery.com/attachments/USDHSCBP/2026/06/05/file_attachments/3675566/Metals%20HTS%20LIST%206426FINAL.docx";
const SECTION_232_MONITOR_URLS = [
  "https://www.cbp.gov/trade/programs-administration/trade-remedies",
  "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/41aa83d"
];
const SECTION_232_WOOD_PRODUCTS_SOURCE_URL = "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/3f69699";
const SECTION_232_VEHICLE_PARTS_PATH = path.join(publicDir, "data", "section232-vehicle-parts.json");
const SECTION_122_ANNEX_II_URL =
  "https://www.whitehouse.gov/wp-content/uploads/2026/02/2026Section122.prc_.ANNEX2_.Final_.pdf";
const CBP_FORCED_LABOR_301_URL = "https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887";
const CBP_FORCED_LABOR_HTS_LIST_URL =
  "https://content.govdelivery.com/attachments/USDHSCBP/2026/07/23/file_attachments/3723786/Forced%20Labor%20HTS%20LIST.pdf";
const FORCED_LABOR_301_SOURCE_URL =
  "https://ustr.gov/sites/default/files/files/Press/Releases/2026/FLIP%20301%20Investigation%20Final%20Action%20FRN%207-23-26%20FINAL.pdf";
const COTTON_ASSESSMENT_URL =
  "https://www.ecfr.gov/current/title-7/subtitle-B/chapter-XI/part-1205/subpart-ECFR80efc31412f8612";
const ECFR_TITLES_API_URL = "https://www.ecfr.gov/api/versioner/v1/titles.json";
const ECFR_TITLE_7_XML_API_BASE = "https://www.ecfr.gov/api/versioner/v1/full";
const ADCVD_OFFICIAL_URL = "https://access.trade.gov/adcvd";
const TRANSLATE_API_BASE = "https://api.mymemory.translated.net/get";
const ADCVD_CSV_PATH = path.resolve(__dirname, "..", "工作流", "中国输美_AD_CVD_HTS_CODE整理_主表.csv");
const ADCVD_SOURCE_XLSX_PATH = path.resolve(__dirname, "..", "工作流", "中国输美_AD_CVD_HTS_CODE整理_2026-07-06.xlsx");

const forcedLabor301SupplementalRows = [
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
    status: ""
  }
];

const adCvdHtsAliasRules = [
  {
    source: "3907600030",
    aliases: ["39076100", "3907610010", "3907610050", "39076900", "3907690010", "3907690050"],
    note: "PET resin AD/CVD orders use current HTSUS 3907.61.00.00 / 3907.69.00.00; older local data used 3907.60.00.30."
  }
];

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

const china301Note20gSeatingOverrides = [
  { prefix: "94016140", code: "9903.88.04", exclude: ["9401614001"] },
  { prefix: "94016960", code: "9903.88.04", exclude: ["9401696001"] },
  { prefix: "94017100", code: "9903.88.04", exclude: ["9401710001", "9401710005", "9401710006", "9401710007"] },
  { prefix: "94017900", code: "9903.88.04", exclude: ["9401790001", "9401790002", "9401790003", "9401790004"] },
  { prefix: "94018020", code: "9903.88.04", exclude: ["9401802001"] },
  { prefix: "94018040", code: "9903.88.04", exclude: ["9401804001"] }
];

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
    hts: normalizeHtsDigits(displayHts),
    displayHts,
    context: "Softwood timber and lumber products, as provided for in U.S. note 37 to Chapter 99.",
    headingGroup: "9903.76.01",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: SECTION_232_WOOD_PRODUCTS_SOURCE_URL
  })),
  ...["9401.61.4011", "9401.61.4031", "9401.61.6011", "9401.61.6031"].map((displayHts) => ({
    chapter99: "9903.76.02",
    hts: normalizeHtsDigits(displayHts),
    displayHts,
    context: "Upholstered wooden furniture products, as provided for in U.S. note 37 to Chapter 99.",
    headingGroup: "9903.76.02",
    source: "CBP Timber and Lumber Section 232 HTS List",
    sourceUrl: SECTION_232_WOOD_PRODUCTS_SOURCE_URL
  })),
  ...["9403.40.9060", "9403.60.8093", "9403.91.0080"].flatMap((displayHts) => ([
    {
      chapter99: "9903.76.03",
      hts: normalizeHtsDigits(displayHts),
      displayHts,
      context: "Completed kitchen cabinets and vanities and their parts, as provided for in U.S. note 37 to Chapter 99.",
      headingGroup: "9903.76.03",
      source: "CBP Timber and Lumber Section 232 HTS List",
      sourceUrl: SECTION_232_WOOD_PRODUCTS_SOURCE_URL
    },
    {
      chapter99: "9903.76.04",
      hts: normalizeHtsDigits(displayHts),
      displayHts,
      context: "Products other than completed kitchen cabinets and vanities and their parts, as provided for in U.S. note 37 to Chapter 99.",
      headingGroup: "9903.76.04",
      source: "CBP Timber and Lumber Section 232 HTS List",
      sourceUrl: SECTION_232_WOOD_PRODUCTS_SOURCE_URL
    }
  ])),
  ...["9903.76.20", "9903.76.21", "9903.76.22", "9903.76.23", "9903.76.24"].flatMap((chapter99) =>
    ["9401.61.4011", "9401.61.4031", "9401.61.6011", "9401.61.6031", "9403.40.9060", "9403.60.8093", "9403.91.0080"].map((displayHts) => ({
      chapter99,
      hts: normalizeHtsDigits(displayHts),
      displayHts,
      context: `Country-specific wood products branch ${chapter99}, as provided for in U.S. note 37 to Chapter 99.`,
      headingGroup: chapter99,
      source: "CBP Timber and Lumber Section 232 HTS List / USITC Chapter 99",
      sourceUrl: SECTION_232_WOOD_PRODUCTS_SOURCE_URL
    }))
  )
];

const cache = new Map();
const syncState = new Map();
const ttl = {
  status: 60 * 60 * 1000,
  search: 60 * 60 * 1000,
  rates: 60 * 60 * 1000,
  chapter: 60 * 60 * 1000,
  section232: 6 * 60 * 60 * 1000,
  cottonAssessment: 24 * 60 * 60 * 1000,
  translation: 7 * 24 * 60 * 60 * 1000,
  adcvd: 24 * 60 * 60 * 1000
};

const syncSources = [
  {
    id: "htsStatus",
    name: "USITC HTS 版本",
    sourceName: "USITC HTS",
    url: "https://hts.usitc.gov/reststop/currentRelease",
    intervalMs: 60 * 60 * 1000,
    description: "官方 HTS 版本、修订号和发布日期。"
  },
  {
    id: "chapter99",
    name: "Chapter 99 附加税",
    sourceName: "USITC HTS Chapter 99",
    url: "https://hts.usitc.gov/reststop/exportList?from=9900&to=9999&format=JSON&styles=false",
    intervalMs: 60 * 60 * 1000,
    description: "301、122、232 等 Chapter 99 税项基础数据。"
  },
  {
    id: "policyRules",
    name: "政策税项监控",
    sourceName: "USTR / CBP / Federal Register",
    url: "https://www.federalregister.gov/api/v1/documents.json",
    intervalMs: 60 * 60 * 1000,
    description: "自动监控新增政策税项、到期停用和待复核公告。"
  },
  {
    id: "forcedLabor301",
    name: "新301 强迫劳动税项",
    sourceName: "CBP Section 301 Forced Labor Import Duties",
    url: CBP_FORCED_LABOR_301_URL,
    intervalMs: 60 * 60 * 1000,
    description: "由政策税项监控派生的 9903.05.31 中国原产商品 12.5% 兼容快照。"
  },
  {
    id: "forcedLaborExemptions",
    name: "新301排除清单",
    sourceName: "CBP Forced Labor HTS List",
    url: CBP_FORCED_LABOR_301_URL,
    intervalMs: 60 * 60 * 1000,
    description: "解析9903.05.85-9903.05.92排除规则，统计有效、到期、精确HTS及条件类项目。"
  },
  {
    id: "section122",
    name: "122 Annex II 排除清单",
    sourceName: "White House Section 122 Annex II",
    url: SECTION_122_ANNEX_II_URL,
    intervalMs: 24 * 60 * 60 * 1000,
    description: "用于判断 9903.03.01 排除项，命中时不计入 122 临时关税。"
  },
  {
    id: "section232",
    name: "232 金属、车辆与木制品清单",
    sourceName: "CBP / GovDelivery Section 232 HTS Lists",
    url: SECTION_232_FALLBACK_METALS_LIST_URL,
    monitorUrls: SECTION_232_MONITOR_URLS,
    intervalMs: 6 * 60 * 60 * 1000,
    description: "每 6 小时抓取 CBP Metals、汽车零部件、中重型车辆零部件，并附加 CBP 木制品 232 官方公告清单。"
  },
  {
    id: "cotton",
    name: "棉费 Import Assessment",
    sourceName: "eCFR 7 CFR 1205",
    url: COTTON_ASSESSMENT_URL,
    intervalMs: 24 * 60 * 60 * 1000,
    description: "棉类商品 Import Assessment Table。"
  },
  {
    id: "adcvdOfficial",
    name: "AD/CVD 官方 ACCESS",
    sourceName: "ITA ACCESS AD/CVD",
    url: ADCVD_OFFICIAL_URL,
    intervalMs: 24 * 60 * 60 * 1000,
    description: "官方反倾销反补贴站点在线状态监控；官方站点为 Blazor 应用。"
  },
  {
    id: "adcvdLocal",
    name: "AD/CVD HTS 匹配库",
    sourceName: "本地 AD/CVD 整理表",
    url: ADCVD_OFFICIAL_URL,
    intervalMs: 24 * 60 * 60 * 1000,
    description: "用于按 HTS CODE 提示 AD/CVD 命中，来源为本地整理表并关联官方 ACCESS。"
  }
];

const chineseAliases = new Map([
  ["咖啡", "coffee"],
  ["咖啡机", "coffee maker"],
  ["茶", "tea"],
  ["手机", "cellular phone"],
  ["电话", "telephone"],
  ["电脑", "computer"],
  ["笔记本电脑", "laptop computer"],
  ["耳机", "headphones"],
  ["鞋", "footwear shoes"],
  ["服装", "apparel clothing"],
  ["衣服", "apparel clothing"],
  ["服饰", "apparel clothing garment garments"],
  ["衣物", "apparel clothing garment garments"],
  ["成衣", "apparel clothing garment garments"],
  ["无人机", "unmanned aircraft"],
  ["无人飞行器", "unmanned aircraft"],
  ["钟表", "watch watches clock clocks"],
  ["手表", "watch watches"],
  ["滴剂", "medicaments drops measured doses"],
  ["滴液", "medicaments drops measured doses"],
  ["眼药水", "medicaments primarily affecting the eyes"],
  ["生物制品", "antisera blood fractions immunological products vaccines cell cultures"],
  ["生物制剂", "antisera blood fractions immunological products vaccines cell cultures"],
  ["疫苗", "vaccines"],
  ["血清", "antisera sera"],
  ["药品", "medicaments pharmaceutical products"],
  ["药物", "medicaments pharmaceutical products"],
  ["医药", "pharmaceutical products"],
  ["医疗器械", "medical surgical dental veterinary instruments appliances"],
  ["医疗设备", "medical surgical dental veterinary instruments appliances"],
  ["X 光/辐射设备", "x-ray apparatus radiation-emitting apparatus"],
  ["X光/辐射设备", "x-ray apparatus radiation-emitting apparatus"],
  ["X 光", "x-ray apparatus"],
  ["X光", "x-ray apparatus"],
  ["X射线", "x-ray apparatus"],
  ["辐射设备", "radiation-emitting apparatus"],
  ["棉签", "swab swabs flocked swabs"],
  ["玩具", "toy"],
  ["家具", "furniture"],
  ["灯", "lamp lighting"],
  ["电池", "battery"],
  ["太阳能板", "solar panel"],
  ["自行车", "bicycle"],
  ["眼镜", "spectacles eyewear"],
  ["包", "bag handbag"],
  ["箱包", "luggage bag"],
  ["塑料", "plastic"],
  ["钢", "steel"],
  ["铝", "aluminum"],
  ["木制品", "wood article"],
  ["陶瓷", "ceramic"],
  ["纺织品", "textile"],
  ["螺丝", "screw fastener"],
  ["泵", "pump"],
  ["阀门", "valve"],
  ["轴承", "bearing"],
  ["化妆品", "cosmetic"],
  ["食品", "food preparation"],
  ["纸", "paper paperboard"],
  ["纸张", "paper paperboard"],
  ["纸板", "paperboard"],
  ["热敏纸", "thermal paper heat-sensitive paper"],
  ["收银纸", "thermal paper"]
]);

const exactDescriptionTranslations = new Map([
  [
    "Machines which perform two or more of the functions of printing, copying or facsimile transmission, capable of connecting to an automatic data processing machine or to a network",
    "可连接自动数据处理设备或网络，并能执行打印、复印或传真传输中两项或多项功能的机器。"
  ],
  [
    "Flat panel display modules, other than flat panel display modules for articles of subheadings 8528.59, 8528.69, 8528.72 and 8528.73",
    "平板显示模组，但第8528.59、8528.69、8528.72及8528.73子目所列平板显示模组除外。"
  ],
  ["Sugar confectionery (including white chocolate), not containing cocoa:", "糖食（包括白巧克力），不含可可。"],
  [
    "Described in general note 15 of the tariff schedule and entered pursuant to its provisions",
    "根据《美国协调关税税则》总注释15的描述并按其规定申报。"
  ],
  [
    "Tricycles, scooters, pedal cars and similar wheeled toys; dollsʼ carriages; dolls, other toys; reduced-scale (“scaleˮ) models and similar recreational models, working or not; puzzles of all kinds; parts and accessories thereof",
    "三轮车、踏板车、脚踏汽车及类似带轮玩具；玩偶车；玩偶及其他玩具；缩小比例模型及类似娱乐模型（无论是否可工作）；各类拼图；以及上述商品的零件和附件。"
  ],
  ["Under 3 years of age", "适用于3岁以下儿童。"],
  ["3 to 12 years of age", "适用于3至12岁儿童。"],
  ["Electric motors and generators (excluding generating sets):", "电动机和发电机（不包括发电机组）："],
  ["Other alternating-current motors, multiphase:", "其他多相交流电动机："],
  ["Other AC motors, multi-phase:", "其他多相交流电动机："],
  ["Other AC motors, single-phase:", "其他单相交流电动机："],
  ["Of an output exceeding 750 W but not exceeding 75 kW:", "输出功率超过750瓦但不超过75千瓦："],
  ["Exceeding 750 W but not exceeding 14.92 kW", "输出功率超过750瓦但不超过14.92千瓦。"],
  ["Brushless", "无刷式。"],
  ["Coffee or tea makers", "咖啡机或茶具"],
  ["Automatic drip and pump type", "自动滴滤式及泵压式"],
  ["Percolator", "渗滤式咖啡壶"],
  ["Not decaffeinated", "未脱咖啡因"],
  ["Decaffeinated", "脱咖啡因"],
  ["Coffee husks and skins", "咖啡果壳和果皮"],
  ["Coffee substitutes containing coffee", "含咖啡的咖啡代用品"],
  ["Instant coffee, not flavored", "未调味速溶咖啡"],
  ["Non-dairy coffee whiteners", "非乳制咖啡伴侣"],
  ["Multiple loudspeakers, mounted in the same enclosure", "多个扬声器，安装在同一音箱箱体内"],
  ["Single loudspeakers, mounted in their enclosures", "单个扬声器，安装在音箱箱体内"],
  ["Headphones and earphones, whether or not combined with a microphone", "头戴式耳机和耳塞式耳机，无论是否带麦克风"],
  ["T-shirts, singlets and other vests, knitted or crocheted", "针织或钩编的T恤衫、汗衫及其他背心"],
  ["T-shirts, singlets and other vests", "T恤衫、汗衫及其他背心"],
  ["Women's (339)", "女式（339）"],
  ["Men's (338)", "男式（338）"],
  ["Boys' (338)", "男童（338）"],
  ["Girls' (339)", "女童（339）"],
  ["Other", "其他"],
  ["Certified organic", "有机认证"],
  ["Males", "雄性"],
  ["Females", "雌性"],
  ["Male", "雄性"],
  ["Female", "雌性"],
  ["Imported for immediate slaughter", "进口后立即屠宰"],
  ["For immediate slaughter", "供立即屠宰"],
  ["Cows imported specially for dairy purposes", "专供乳用进口母牛"],
  ["Breeding animals other than purebred breeding animals", "纯种繁殖动物以外的繁殖动物"],
  ["Breeding stock, whether or not purebred", "种畜禽，不论是否纯种"],
  ["Layer-type (egg-type)", "蛋用型"],
  ["Broiler-type (meat-type)", "肉用型"],
  ["Live horses, asses, mules and hinnies:", "活动物：马、驴、骡及驴骡"],
  ["Live sheep and goats:", "活动物：绵羊及山羊"],
  ["Live poultry of the following kinds: Chickens, ducks, geese, turkeys and guineas:", "下列活动家禽：鸡、鸭、鹅、火鸡及珍珠鸡"],
  ["Of a kind for processing as described in statistical note 3 to this chapter", "属于本章统计注释3所述供加工种类"],
  ["Other cuts with bone in:", "其他带骨肉块："],
  ["Other cuts with bone in", "其他带骨肉块"],
  ["Not cut in pieces, fresh or chilled", "未切块，鲜或冷藏"],
  ["Not cut in pieces, frozen", "未切块，冷冻"],
  ["High-quality beef cuts", "优质牛肉块"],
  ["Packaged for retail sale", "零售包装"],
  ["With a dissipation rate of less than 1 W", "耗散功率低于1瓦"],
  ["Horses:", "马："],
  ["Cattle:", "牛："],
  ["Dairy:", "乳用："],
  ["Mammals:", "哺乳动物："],
  ["Birds:", "鸟类："],
  ["Insects:", "昆虫："],
  ["Guinea fowls", "珍珠鸡"],
  ["Purebred breeding animals", "纯种繁殖动物"]
]);

const phraseTranslations = [
  ["The duty provided in the applicable subheading", "适用子目规定的税率"],
  ["articles the product of China", "中国原产商品"],
  ["articles the product of Mexico", "墨西哥原产商品"],
  ["articles the product of Canada", "加拿大原产商品"],
  ["as provided for in", "按照"],
  ["Except as provided in", "除以下规定外"],
  ["provided for in subheading", "归入子目"],
  ["whether or not", "无论是否"],
  ["not roasted", "未烘焙"],
  ["roasted", "烘焙"],
  ["decaffeinated", "脱咖啡因"],
  ["coffee husks and skins", "咖啡果壳和果皮"],
  ["coffee substitutes", "咖啡代用品"],
  ["containing coffee", "含咖啡"],
  ["in any proportion", "任何比例"],
  ["extracts, essences and concentrates", "提取物、香精及浓缩物"],
  ["preparations with a basis of", "以其为基础的制品"],
  ["coffee or tea makers", "咖啡机或茶具"],
  ["automatic drip", "自动滴滤式"],
  ["pump type", "泵压式"],
  ["electrothermic", "电热式"],
  ["for domestic purposes", "家用"],
  ["designed to", "设计用于"],
  ["men's or boys'", "男式或男童"],
  ["women's or girls'", "女式或女童"],
  ["men's", "男式"],
  ["women's", "女式"],
  ["boys'", "男童"],
  ["girls'", "女童"],
  ["children's", "儿童"],
  ["infants'", "婴幼儿"],
  ["t-shirts", "T恤衫"],
  ["singlets", "汗衫"],
  ["tank tops", "背心"],
  ["other vests", "其他背心"],
  ["vests", "背心"],
  ["shirts", "衬衫"],
  ["blouses", "女式衬衫"],
  ["trousers", "长裤"],
  ["shorts", "短裤"],
  ["dresses", "连衣裙"],
  ["skirts", "半身裙"],
  ["sweaters", "毛衣"],
  ["pullovers", "套头衫"],
  ["knitted or crocheted", "针织或钩编"],
  ["knitted", "针织"],
  ["crocheted", "钩编"],
  ["of cotton", "棉制"],
  ["of man-made fibers", "化学纤维制"],
  ["of wool", "羊毛制"],
  ["multiple loudspeakers", "多个扬声器"],
  ["single loudspeakers", "单个扬声器"],
  ["loudspeakers", "扬声器"],
  ["speaker", "扬声器"],
  ["mounted in the same enclosure", "安装在同一音箱箱体内"],
  ["mounted in their enclosures", "安装在各自箱体内"],
  ["mounted", "安装"],
  ["same enclosure", "同一箱体"],
  ["enclosure", "箱体"],
  ["microphone", "麦克风"],
  ["audio-frequency electric amplifiers", "音频电放大器"],
  ["sound amplifier sets", "扩音设备"],
  ["stainless steel", "不锈钢"],
  ["plastic", "塑料"],
  ["wood", "木材"],
  ["aluminum", "铝"],
  ["iron or steel", "钢铁"],
  ["cotton", "棉"],
  ["textile", "纺织"],
  ["footwear", "鞋类"],
  ["apparel", "服装"],
  ["furniture", "家具"],
  ["toys", "玩具"],
  ["lamps", "灯具"],
  ["parts", "零件"],
  ["accessories", "附件"],
  ["other", "其他"],
  ["free", "免税"],
  ["goods provided for in subheading", "归入子目的商品"],
  ["provided for in subheading", "归入子目"],
  ["provided in subheading", "归入子目"],
  ["as provided for in subdivision", "按分项规定"],
  ["as provided for in", "按以下规定"],
  ["and except as provided for", "且除另有规定外"],
  ["except as provided for", "除另有规定外"],
  ["except as provided in", "除以下规定外"],
  ["except for products described in", "不包括以下所述产品"],
  ["not elsewhere specified or included", "未列名或未包括的"],
  ["parts and accessories thereof", "其零件及附件"],
  ["parts and accessories", "零件及附件"],
  ["parts thereof", "其零件"],
  ["and parts thereof", "及其零件"],
  ["thereof", "其"],
  ["with or without", "不论是否带有"],
  ["whether or not assembled", "无论是否组装"],
  ["whether or not coated", "无论是否涂覆"],
  ["whether or not decorated", "无论是否装饰"],
  ["whether or not printed", "无论是否印刷"],
  ["of the following kinds", "下列种类"],
  ["the following kinds", "下列种类"],
  ["following kinds", "下列种类"],
  ["other than", "除...以外"],
  ["including", "包括"],
  ["excluding", "不包括"],
  ["similar", "类似"],
  ["suitable for use", "适合用于"],
  ["for use with", "与...配套使用"],
  ["for use in", "用于"],
  ["of a kind described in statistical note", "属于统计注释所述种类"],
  ["of a kind described in", "属于以下所述种类"],
  ["of a kind suitable for", "适合用于"],
  ["of a kind", "某类"],
  ["kind described in statistical note", "统计注释所述种类"],
  ["described in additional U.S. note", "附加美国注释所述"],
  ["described in additional", "附加注释所述"],
  ["described in general note", "总注释所述"],
  ["products described in additional", "附加注释所述产品"],
  ["to this subchapter", "本分章"],
  ["to this chapter", "本章"],
  ["to chapter", "第...章"],
  ["to section", "第...类"],
  ["statistical note", "统计注释"],
  ["additional U.S. note", "附加美国注释"],
  ["general note", "总注释"],
  ["compiler's note", "编者注"],
  ["subchapter", "分章"],
  ["chapter", "章"],
  ["heading", "品目"],
  ["headings", "品目"],
  ["subheading", "子目"],
  ["subdivision", "分项"],
  ["tariff schedule", "税则"],
  ["subject to the quantitative limits", "受数量限制"],
  ["subject to cotton restraints", "受棉制品限制"],
  ["subject to wool restraints", "受羊毛制品限制"],
  ["subject to man-made fiber restraints", "受化学纤维制品限制"],
  ["subject to", "受...约束"],
  ["entered pursuant to its provisions", "根据其规定申报"],
  ["pursuant to its provisions", "根据其规定"],
  ["entered for consumption", "申报进口供消费"],
  ["withdrawn from warehouse for consumption", "从保税仓提出供消费"],
  ["for consumption", "供消费"],
  ["entered", "申报进口"],
  ["imported", "进口"],
  ["loading and in transit", "已装运并在运输途中"],
  ["final mode of transit", "最终运输方式"],
  ["vessel at the port of", "船舶在装货港"],
  ["eastern daylight time", "美国东部夏令时间"],
  ["United States Trade Representative", "美国贸易代表"],
  ["trade representative", "贸易代表"],
  ["granted by the", "由...授予"],
  ["covered by an exclusion", "适用排除"],
  ["exclusion", "排除"],
  ["in any year", "任一年度"],
  ["any formulations containing such compound", "含该化合物的任何制剂"],
  ["such compound", "该化合物"],
  ["any", "任何"],
  ["and any", "及任何"],
  ["not exceeding", "不超过"],
  ["not over", "不超过"],
  ["not less than", "不低于"],
  ["less than", "低于"],
  ["more than", "超过"],
  ["or more", "及以上"],
  ["or less", "及以下"],
  ["or over", "及以上"],
  ["but not over", "但不超过"],
  ["but not exceeding", "但不超过"],
  ["but less than", "但低于"],
  ["kg or more but less than", "千克及以上但低于"],
  ["g or more but less than", "克及以上但低于"],
  ["valued not over", "价值不超过"],
  ["valued less than", "价值低于"],
  ["valued under", "价值低于"],
  ["valued over", "价值超过"],
  ["valued", "价值为"],
  ["weighing less than", "重量低于"],
  ["weighing not more than", "重量不超过"],
  ["weighing more than", "重量超过"],
  ["weighing", "重量为"],
  ["containing more than", "含量超过"],
  ["containing less than", "含量低于"],
  ["containing over", "含量超过"],
  ["containing by weight", "按重量计含有"],
  ["percent or more by weight", "按重量计不少于百分之"],
  ["by weight", "按重量计"],
  ["net weight", "净重"],
  ["gross weight", "毛重"],
  ["weight", "重量"],
  ["per hour", "每小时"],
  ["per", "每"],
  ["each", "每件"],
  ["dozen", "打"],
  ["square meters", "平方米"],
  ["square meter", "平方米"],
  ["meters", "米"],
  ["meter", "米"],
  ["centimeters", "厘米"],
  ["centimeter", "厘米"],
  ["millimeters", "毫米"],
  ["millimeter", "毫米"],
  ["diameter", "直径"],
  ["width exceeding", "宽度超过"],
  ["width", "宽度"],
  ["thickness", "厚度"],
  ["in thickness", "厚度为"],
  ["capacity", "容量"],
  ["output", "输出功率"],
  ["power", "功率"],
  ["voltage", "电压"],
  ["current", "电流"],
  ["live animals", "活动物"],
  ["live", "活的"],
  ["animals", "动物"],
  ["animal", "动物"],
  ["horses", "马"],
  ["asses", "驴"],
  ["mules", "骡"],
  ["hinnies", "驴骡"],
  ["bovine animals", "牛科动物"],
  ["bovine", "牛科"],
  ["cattle", "牛"],
  ["breeding animals", "繁殖动物"],
  ["breeding stock", "种畜禽"],
  ["purebred", "纯种"],
  ["breeding", "繁殖"],
  ["cows", "母牛"],
  ["cow", "母牛"],
  ["bulls", "公牛"],
  ["steers", "阉牛"],
  ["heifers", "小母牛"],
  ["swine", "猪"],
  ["sheep", "绵羊"],
  ["goats", "山羊"],
  ["poultry", "家禽"],
  ["chickens", "鸡"],
  ["turkeys", "火鸡"],
  ["ducks", "鸭"],
  ["geese", "鹅"],
  ["guinea fowls", "珍珠鸡"],
  ["guineas", "珍珠鸡"],
  ["fish fillets", "鱼片"],
  ["fish", "鱼"],
  ["aquatic invertebrates", "水生无脊椎动物"],
  ["crustaceans", "甲壳动物"],
  ["molluscs", "软体动物"],
  ["shrimp", "虾"],
  ["shrimps", "虾"],
  ["prawns", "对虾"],
  ["crabs", "蟹"],
  ["lobsters", "龙虾"],
  ["meat", "肉"],
  ["fresh or chilled", "鲜或冷藏"],
  ["or chilled", "或冷藏"],
  ["cut in pieces", "切块"],
  ["cuts with bone in", "带骨肉块"],
  ["with bone in", "带骨"],
  ["cuts thereof", "其肉块"],
  ["cuts", "肉块"],
  ["hams", "火腿"],
  ["shoulders", "肩肉"],
  ["carcasses", "胴体"],
  ["half-carcasses", "半胴体"],
  ["veal", "小牛肉"],
  ["beef", "牛肉"],
  ["pork", "猪肉"],
  ["lamb", "羔羊肉"],
  ["mutton", "羊肉"],
  ["edible meat offal", "可食用肉杂碎"],
  ["offal", "杂碎"],
  ["dairy produce", "乳制品"],
  ["milk", "乳"],
  ["cream", "奶油"],
  ["cheese", "奶酪"],
  ["butter", "黄油"],
  ["eggs", "蛋"],
  ["honey", "蜂蜜"],
  ["vegetables", "蔬菜"],
  ["vegetable", "蔬菜"],
  ["fruit", "水果"],
  ["fruits", "水果"],
  ["nuts", "坚果"],
  ["edible nuts", "食用坚果"],
  ["potatoes", "马铃薯"],
  ["tomatoes", "番茄"],
  ["onions", "洋葱"],
  ["garlic", "大蒜"],
  ["mushrooms", "蘑菇"],
  ["truffles", "松露"],
  ["matsutake", "松茸"],
  ["peppers", "辣椒"],
  ["chili peppers", "辣椒"],
  ["greenhouse", "温室种植"],
  ["green", "绿色"],
  ["red", "红色"],
  ["yellow", "黄色"],
  ["orange", "橙色"],
  ["fresh", "鲜的"],
  ["frozen", "冷冻"],
  ["dried", "干制"],
  ["prepared", "已配制"],
  ["preserved", "保藏"],
  ["processing", "加工"],
  ["cereals", "谷物"],
  ["wheat", "小麦"],
  ["corn", "玉米"],
  ["maize", "玉米"],
  ["rice", "稻米"],
  ["soybeans", "大豆"],
  ["soya beans", "大豆"],
  ["oil seeds", "油籽"],
  ["vegetable oils", "植物油"],
  ["animal or vegetable fats and oils", "动植物油脂"],
  ["sauces", "调味汁"],
  ["seasonings", "调味料"],
  ["beverages", "饮料"],
  ["waters", "水"],
  ["spirits", "烈酒"],
  ["vinegar", "醋"],
  ["fit for human consumption", "适合人类食用"],
  ["human consumption", "人类食用"],
  ["unfit for human consumption", "不适合人类食用"],
  ["flours", "粉"],
  ["meals", "粗粉"],
  ["pellets", "团粒"],
  ["loaves", "块状"],
  ["grating", "磨碎"],
  ["tobacco", "烟草"],
  ["salt", "盐"],
  ["sulfur", "硫"],
  ["earths", "土石"],
  ["stone", "石材"],
  ["ores", "矿石"],
  ["slag", "矿渣"],
  ["ash", "灰"],
  ["mineral fuels", "矿物燃料"],
  ["mineral oils", "矿物油"],
  ["inorganic chemicals", "无机化学品"],
  ["organic chemicals", "有机化学品"],
  ["chemicals", "化学品"],
  ["chemical", "化学"],
  ["acid", "酸"],
  ["acids", "酸"],
  ["salts", "盐类"],
  ["mixtures", "混合物"],
  ["compounds", "化合物"],
  ["preparations", "制剂"],
  ["pharmaceutical products", "药品"],
  ["medicaments", "药品"],
  ["vitamins", "维生素"],
  ["vaccines", "疫苗"],
  ["fertilizers", "肥料"],
  ["paints", "油漆"],
  ["varnishes", "清漆"],
  ["dyes", "染料"],
  ["pigments", "颜料"],
  ["essential oils", "精油"],
  ["cosmetics", "化妆品"],
  ["soap", "肥皂"],
  ["detergents", "洗涤剂"],
  ["waxes", "蜡"],
  ["adhesives", "胶粘剂"],
  ["plastics", "塑料"],
  ["articles thereof", "其制品"],
  ["rubber", "橡胶"],
  ["leather", "皮革"],
  ["raw hides and skins", "生皮及皮张"],
  ["hides", "皮张"],
  ["skins", "皮"],
  ["travel goods", "旅行用品"],
  ["bags", "包袋"],
  ["handbags", "手提包"],
  ["luggage", "行李箱包"],
  ["wood and articles of wood", "木及木制品"],
  ["articles of wood", "木制品"],
  ["wooden", "木制"],
  ["cork", "软木"],
  ["paper and paperboard", "纸及纸板"],
  ["paperboard", "纸板"],
  ["paper", "纸"],
  ["printed books", "印刷书籍"],
  ["printed", "印刷"],
  ["labels", "标签"],
  ["textile materials", "纺织材料"],
  ["textile fabrics", "纺织物"],
  ["textiles", "纺织品"],
  ["fabrics", "织物"],
  ["fabric", "织物"],
  ["woven fabrics", "机织物"],
  ["woven", "机织"],
  ["nonwovens", "非织造布"],
  ["felt", "毡"],
  ["wadding", "絮胎"],
  ["yarn", "纱线"],
  ["fibers", "纤维"],
  ["fibres", "纤维"],
  ["fine animal hair", "动物细毛"],
  ["animal hair", "动物毛"],
  ["silk waste", "绢丝废料"],
  ["silk", "丝"],
  ["wool", "羊毛"],
  ["cotton restraints", "棉制品限制"],
  ["wool restraints", "羊毛制品限制"],
  ["man-made fiber restraints", "化纤制品限制"],
  ["man-made fiber", "化学纤维"],
  ["man-made fibres", "化学纤维"],
  ["synthetic fibers", "合成纤维"],
  ["artificial fibers", "人造纤维"],
  ["carpets", "地毯"],
  ["floor coverings", "地面铺装材料"],
  ["special woven fabrics", "特种机织物"],
  ["impregnated textile fabrics", "浸渍纺织物"],
  ["knitted apparel", "针织服装"],
  ["non-knitted apparel", "非针织服装"],
  ["wearing apparel", "服装"],
  ["garments", "服装"],
  ["garment", "服装"],
  ["coats", "外套"],
  ["jackets", "夹克"],
  ["suits", "套装"],
  ["ensembles", "套装"],
  ["breeches", "马裤"],
  ["hosiery", "袜类"],
  ["socks", "袜子"],
  ["gloves", "手套"],
  ["mittens", "连指手套"],
  ["scarves", "围巾"],
  ["shawls", "披肩"],
  ["brassieres", "胸罩"],
  ["underpants", "内裤"],
  ["headgear", "帽类"],
  ["hats", "帽子"],
  ["footwear with outer soles", "带外底鞋类"],
  ["outer soles", "外底"],
  ["uppers", "鞋面"],
  ["ceramic products", "陶瓷产品"],
  ["ceramic", "陶瓷"],
  ["glassware", "玻璃器皿"],
  ["glass", "玻璃"],
  ["precious stones", "宝石"],
  ["precious metals", "贵金属"],
  ["jewelry", "首饰"],
  ["imitation jewelry", "仿首饰"],
  ["iron and steel", "钢铁"],
  ["articles of iron or steel", "钢铁制品"],
  ["steel", "钢"],
  ["iron", "铁"],
  ["copper", "铜"],
  ["nickel", "镍"],
  ["lead", "铅"],
  ["zinc", "锌"],
  ["tin", "锡"],
  ["base metals", "贱金属"],
  ["metal", "金属"],
  ["tools", "工具"],
  ["cutlery", "餐具"],
  ["hardware", "五金件"],
  ["mountings", "安装件"],
  ["fittings", "配件"],
  ["containers", "容器"],
  ["bottles", "瓶"],
  ["boxes", "箱盒"],
  ["machinery and mechanical appliances", "机械及机械器具"],
  ["machinery", "机械"],
  ["machines", "机器"],
  ["machine", "机器"],
  ["apparatus", "装置"],
  ["equipment", "设备"],
  ["appliances", "器具"],
  ["boilers", "锅炉"],
  ["boiler", "锅炉"],
  ["steam turbines", "蒸汽轮机"],
  ["turbines", "涡轮机"],
  ["electric motors and generators", "电动机和发电机"],
  ["electric motors", "电动机"],
  ["generating sets", "发电机组"],
  ["alternating-current motors", "交流电动机"],
  ["generators", "发电机"],
  ["generator", "发电机"],
  ["engines", "发动机"],
  ["motors", "电动机"],
  ["multiphase", "多相"],
  ["brushless", "无刷式"],
  ["pumps", "泵"],
  ["valves", "阀门"],
  ["bearings", "轴承"],
  ["compressors", "压缩机"],
  ["fans", "风机"],
  ["filters", "过滤器"],
  ["molds", "模具"],
  ["moulds", "模具"],
  ["heat exchangers", "换热器"],
  ["condensers", "冷凝器"],
  ["furnaces", "炉"],
  ["presses", "压力机"],
  ["shearing machines", "剪切机"],
  ["bending rolls", "卷板机"],
  ["press brakes", "折弯机"],
  ["numerically controlled", "数控"],
  ["used or rebuilt", "旧的或翻新的"],
  ["electrical machinery and equipment", "电机、电气设备及其零件"],
  ["electrical machines and apparatus", "电气机器及装置"],
  ["electrical", "电气"],
  ["electronic", "电子"],
  ["integrated circuits", "集成电路"],
  ["semiconductor devices", "半导体器件"],
  ["dissipation rate", "耗散功率"],
  ["printed circuits", "印刷电路"],
  ["batteries", "电池"],
  ["battery", "电池"],
  ["accumulators", "蓄电池"],
  ["conductors", "导体"],
  ["connectors", "连接器"],
  ["switches", "开关"],
  ["relays", "继电器"],
  ["transformers", "变压器"],
  ["static converters", "静态变流器"],
  ["lamps", "灯"],
  ["lighting fittings", "照明装置"],
  ["display modules", "显示模组"],
  ["monitors", "显示器"],
  ["projectors", "投影仪"],
  ["telephone sets", "电话机"],
  ["smartphones", "智能手机"],
  ["automatic data processing", "自动数据处理"],
  ["optical instruments", "光学仪器"],
  ["medical instruments", "医疗仪器"],
  ["measuring instruments", "测量仪器"],
  ["checking instruments", "检测仪器"],
  ["measuring or checking", "测量或检测"],
  ["surgical", "外科"],
  ["dental", "牙科"],
  ["veterinary", "兽医"],
  ["clocks", "钟"],
  ["watches", "表"],
  ["musical instruments", "乐器"],
  ["arms", "武器"],
  ["ammunition", "弹药"],
  ["vehicles", "车辆"],
  ["vehicle", "车辆"],
  ["motor vehicles", "机动车辆"],
  ["motor cars", "小汽车"],
  ["transport of persons", "载人运输"],
  ["transport of goods", "载货运输"],
  ["tractors", "拖拉机"],
  ["trailers", "挂车"],
  ["motorcycles", "摩托车"],
  ["bicycles", "自行车"],
  ["cycles", "脚踏车"],
  ["aircraft", "航空器"],
  ["spacecraft", "航天器"],
  ["unmanned aircraft", "无人机"],
  ["ships", "船舶"],
  ["boats", "船"],
  ["furniture", "家具"],
  ["bedding", "寝具"],
  ["mattresses", "床垫"],
  ["seats", "座椅"],
  ["chairs", "椅子"],
  ["toys", "玩具"],
  ["games", "游戏用品"],
  ["sports equipment", "运动器材"],
  ["works of art", "艺术品"],
  ["antiques", "古董"],
  ["articles", "制品"],
  ["products", "产品"],
  ["materials", "材料"],
  ["goods", "商品"],
  ["packaged for retail sale", "零售包装"],
  ["put up for retail sale", "零售包装"],
  ["put up in sets", "成套包装"],
  ["retail sale", "零售"],
  ["suitable for infants", "适合婴幼儿"],
  ["young children", "幼儿"],
  ["dietetic purposes", "膳食用途"],
  ["packaged", "包装"],
  ["package", "包装"],
  ["sets", "套装"],
  ["set", "套装"],
  ["and", "及"],
  ["or", "或"],
  ["containing", "含有"],
  ["having", "具有"],
  ["percent", "%"],
  ["note", "注释"],
  ["exceeding", "超过"],
  ["used", "使用的"],
  ["such", "该"],
  ["which", "其"],
  ["except", "除...外"],
  ["foregoing", "上述"],
  ["its", "其"],
  ["certified", "认证"],
  ["provided", "规定"],
  ["use", "使用"],
  ["designed", "设计"],
  ["their", "其"],
  ["product", "产品"],
  ["before", "之前"],
  ["that", "该"],
  ["are", "为"],
  ["those of", "属于"],
  ["those", "这些"],
  ["otherwise", "另有"],
  ["specified in", "规定于"],
  ["specified", "规定"],
  ["inclusive", "含首尾项"],
  ["of a", "一种"],
  ["of an", "一种"],
  ["made of", "由...制成"],
  ["material", "材料"],
  ["pair", "双"],
  ["liter", "升"],
  ["liters", "升"],
  ["number", "数量"],
  ["period", "期间"],
  ["length", "长度"],
  ["surface", "表面"],
  ["type", "类型"],
  ["rate", "功率"],
  ["dissipation", "耗散"],
  ["base", "基"],
  ["water", "水"],
  ["oil", "油"],
  ["blue", "蓝色"],
  ["black", "黑色"],
  ["white", "白色"],
  ["brown", "棕色"],
  ["single", "单个"],
  ["coated", "涂覆"],
  ["uncoated", "未涂覆"],
  ["plated", "镀覆"],
  ["laminated", "层压"],
  ["mixed mainly or solely", "主要或完全混合"],
  ["mixtures of", "混合物"],
  ["waste", "废料"],
  ["scrap", "废料"],
  ["powder", "粉末"],
  ["powders", "粉末"],
  ["satin weave or twill weave", "缎纹或斜纹组织"],
  ["satin weave", "缎纹组织"],
  ["twill weave", "斜纹组织"],
  ["plain weave", "平纹组织"],
  ["weave", "组织"],
  ["poplin or broadcloth", "府绸或阔幅布"],
  ["oxford cloth", "牛津布"],
  ["cheesecloth", "粗棉布"],
  ["printcloth", "印花坯布"],
  ["sheeting", "床单布"],
  ["for example", "例如"],
  ["or withdrawn from warehouse", "或从保税仓提出"],
  ["for consumption before", "在以下时间前供消费"],
  ["if entered during the", "如在以下期间申报"],
  ["limits specified in", "规定限额见"],
  ["as described in statistical note", "如统计注释所述"],
  ["each covered by an exclusion", "每项均适用排除"],
  ["exclusion granted by the", "由以下机构授予的排除"],
  ["other than those of", "不属于"],
  ["provided for in subheadings", "归入子目"],
  ["in headings", "列于品目"],
  ["of heading", "属于品目"],
  ["of number", "数量为"],
  ["mm or more but", "毫米及以上但"],
  ["cm or more but", "厘米及以上但"],
  ["percent or more but", "%及以上但"],
  ["weighing not more than", "重量不超过"],
  ["having an outside diameter", "外径为"],
  ["outside diameter", "外径"],
  ["diameter of", "直径为"],
  ["thickness of", "厚度为"],
  ["mm in thickness", "毫米厚"],
  ["kind used for domestic", "家用类型"],
  ["imported as parts of", "作为零件进口用于"],
  ["specially", "专门"],
  ["dairy purposes", "乳用目的"],
  ["purposes", "用途"],
  ["immediate slaughter", "立即屠宰"],
  ["weighing 90 kg or more but less than 200 kg each", "每件重量90千克及以上但低于200千克"],
  ["weighing 200 kg or more but less than 320 kg each", "每件重量200千克及以上但低于320千克"],
  ["weighing 320 kg or more each", "每件重量320千克及以上"],
  ["weighing less than 90 kg each", "每件重量低于90千克"],
  ["weighing 90 kg or more each", "每件重量90千克及以上"],
  ["weighing less than 50 kg each", "每件重量低于50千克"],
  ["weighing 50 kg or more each", "每件重量50千克及以上"],
  ["weighing less than 7 kg each", "每件重量低于7千克"],
  ["weighing 7 kg or more but less than 23 kg each", "每件重量7千克及以上但低于23千克"],
  ["weighing 23 kg or more but less than 50 kg each", "每件重量23千克及以上但低于50千克"],
  ["for immediate slaughter", "供立即屠宰"],
  ["imported specially for dairy purposes", "专供乳用进口"],
  ["specially for dairy purposes", "专供乳用"],
  ["for dairy purposes", "供乳用"],
  ["of a kind for processing as described in statistical note", "统计注释所述供加工种类"],
  ["parts of nuclear reactors", "核反应堆零件"],
  ["nuclear reactors", "核反应堆"],
  ["fuel elements", "燃料元件"],
  ["non-irradiated", "未辐照"],
  ["isotopic separation", "同位素分离"],
  ["steam or other vapor generating boilers", "蒸汽或其他蒸汽发生锅炉"],
  ["vapor generating boilers", "蒸汽发生锅炉"],
  ["steam production", "蒸汽产量"],
  ["watertube boilers", "水管锅炉"],
  ["water boilers", "热水锅炉"],
  ["super-heated water boilers", "过热水锅炉"],
  ["central heating boilers", "集中供暖锅炉"],
  ["auxiliary plant", "辅助设备"],
  ["economizers", "省煤器"],
  ["super-heaters", "过热器"],
  ["soot removers", "除烟灰器"],
  ["gas recoverers", "煤气回收器"],
  ["producer gas", "发生炉煤气"],
  ["water gas", "水煤气"],
  ["acetylene gas", "乙炔气"],
  ["purifiers", "净化器"],
  ["vapor power units", "蒸汽动力装置"]
];

const phraseTranslationEntries = buildPhraseTranslationEntries();

const chapters = chapterTitleCatalog.map(([code, titleZh, titleEn]) => [code, titleEn, titleZh]);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    await serveStatic(res, url.pathname);
  } catch (error) {
    sendJson(res, 500, {
      error: "服务器内部错误",
      detail: process.env.NODE_ENV === "production" ? undefined : error.message
    });
  }
}).listen(port, host, () => {
  console.log(`HTS clearance assistant running at http://localhost:${port}`);
  for (const url of getLocalAccessUrls(port)) {
    console.log(`LAN access: ${url}`);
  }
  startAutoSync();
});

function getLocalAccessUrls(port) {
  if (host !== "0.0.0.0" && host !== "::") {
    return [`http://${host}:${port}`];
  }

  const urls = [];
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === "IPv4" && !address.internal && !address.address.startsWith("169.254.")) {
        urls.push(`http://${address.address}:${port}`);
      }
    }
  }
  return [...new Set(urls)];
}

function startAutoSync() {
  setTimeout(() => {
    refreshSyncSource("all", false).catch((error) => {
      console.warn(`Initial auto sync failed: ${error.message}`);
    });
  }, 3000);

  for (const source of syncSources) {
    setInterval(() => {
      refreshSyncSource(source.id, false).catch((error) => {
        console.warn(`Auto sync failed for ${source.id}: ${error.message}`);
      });
    }, source.intervalMs);
  }
}

async function refreshSyncSource(sourceId = "all", force = false) {
  const selected = sourceId === "all"
    ? syncSources
    : syncSources.filter((source) => source.id === sourceId);

  if (!selected.length) {
    throw new Error(`Unknown sync source: ${sourceId}`);
  }

  const results = [];
  for (const source of selected) {
    results.push(await runSyncTask(source, force));
  }
  return results;
}

async function runSyncTask(source, force = false) {
  setSyncRunning(source.id);
  try {
    let detail = {};
    if (source.id === "htsStatus") {
      const release = await usitcJson("currentRelease", "status:currentRelease", ttl.status, force);
      detail = {
        release: release?.description || release?.title || release?.name || "USITC HTS",
        count: release ? 1 : 0
      };
    } else if (source.id === "chapter99") {
      const data = await usitcJson(
        "exportList?from=9900&to=9999&format=JSON&styles=false",
        "chapter:99",
        ttl.chapter,
        force
      );
      detail = { count: getRows(data).length };
    } else if (source.id === "policyRules") {
      const snapshot = await loadPolicyRulesSnapshot();
      detail = {
        count: snapshot.rules?.length || 0,
        alertCount: snapshot.alerts?.length || 0,
        candidateCount: snapshot.candidates?.length || 0,
        status: snapshot.status || "ok",
        generatedAt: snapshot.generatedAt
      };
    } else if (source.id === "forcedLabor301") {
      const snapshot = await loadForcedLabor301Snapshot();
      const response = await fetch(CBP_FORCED_LABOR_301_URL, { method: "HEAD" });
      if (!response.ok) {
        throw new Error(`CBP forced labor Section 301 source unavailable: ${response.status}`);
      }
      detail = {
        count: snapshot.chapter99Rows?.length || 0,
        effectiveFrom: snapshot.effectiveFrom,
        country: snapshot.country,
        sourceUrl: snapshot.sourceUrl || CBP_FORCED_LABOR_301_URL,
        sourceStatus: response.status
      };
    } else if (source.id === "forcedLaborExemptions") {
      const snapshot = await loadForcedLaborExemptionsSnapshot();
      const response = await fetch(CBP_FORCED_LABOR_HTS_LIST_URL, { method: "HEAD" });
      if (!response.ok) {
        throw new Error(`CBP forced labor HTS list unavailable: ${response.status}`);
      }
      detail = {
        count: snapshot.statistics?.exactExclusionCodes || 0,
        activeRules: snapshot.statistics?.activeRules || 0,
        expiredRules: snapshot.statistics?.expiredRules || 0,
        expiredRule: "9903.05.85 截止 2026-07-28",
        particularArticles: snapshot.statistics?.particularArticles || 0,
        conditionalHtsCodes: snapshot.statistics?.conditionalHtsCodes || 0,
        pdfUrl: snapshot.pdfUrl || CBP_FORCED_LABOR_HTS_LIST_URL,
        sourceStatus: response.status,
        fetchedAt: snapshot.generatedAt
      };
    } else if (source.id === "section122") {
      const snapshot = await loadSection122ExclusionSnapshot();
      const response = await fetch(SECTION_122_ANNEX_II_URL, { method: "HEAD" });
      if (!response.ok) {
        throw new Error(`Section 122 Annex II source unavailable: ${response.status}`);
      }
      detail = {
        count: snapshot.count,
        sourceUrl: snapshot.sourceUrl || SECTION_122_ANNEX_II_URL,
        generatedAt: snapshot.generatedAt,
        sourceStatus: response.status
      };
    } else if (source.id === "section232") {
      const mappings = await loadSection232Mappings(force);
      detail = {
        count: mappings.entries?.length || 0,
        url: mappings.sourceUrl,
        discoveredAt: mappings.discoveredAt,
        effectiveNote: mappings.effectiveNote
      };
    } else if (source.id === "cotton") {
      const table = await loadCottonAssessments(force);
      detail = { count: table.rows?.length || 0 };
    } else if (source.id === "adcvdOfficial") {
      detail = await loadAdCvdOfficialStatus(force);
    } else if (source.id === "adcvdLocal") {
      const data = await loadAdCvdData(force);
      detail = {
        count: data.entries?.length || 0,
        updatedAt: data.updatedAt,
        retainedPreviousEntries: Boolean(data.retainedPreviousEntries),
        csvPath: ADCVD_CSV_PATH,
        officialUrl: ADCVD_OFFICIAL_URL
      };
    }

    return setSyncSuccess(source.id, detail);
  } catch (error) {
    return setSyncError(source.id, error);
  }
}

async function loadSection122ExclusionSnapshot() {
  const filePath = path.join(publicDir, "data", "section122-exclusions.json");
  const data = JSON.parse(await readFile(filePath, "utf8"));
  return {
    ...data,
    count: data.count || data.codes?.length || 0
  };
}

async function loadForcedLaborExemptionsSnapshot() {
  const filePath = path.join(publicDir, "data", "forced-labor-exemptions.json");
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function loadPolicyRulesSnapshot() {
  const filePath = path.join(publicDir, "data", "policy-rules.json");
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    const forcedLabor = await loadForcedLabor301Snapshot();
    return {
      generatedAt: forcedLabor.generatedAt || new Date().toISOString(),
      status: "warning",
      rules: [],
      alerts: [{
        severity: "warning",
        title: "policy-rules.json 不存在",
        message: "当前回退到 forced-labor-301.json 兼容快照。"
      }],
      supplementalChapter99Rows: forcedLabor.chapter99Rows || []
    };
  }
}

async function loadForcedLabor301Snapshot() {
  const filePath = path.join(publicDir, "data", "forced-labor-301.json");
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return {
      generatedAt: new Date().toISOString(),
      sourceName: "USTR Section 301 Forced Labor Final Action",
      sourceUrl: FORCED_LABOR_301_SOURCE_URL,
      effectiveFrom: "2026-07-24T04:01:00.000Z",
      country: "China",
      chapter99Rows: forcedLabor301SupplementalRows
    };
  }
}

function setSyncRunning(id) {
  const previous = syncState.get(id) || {};
  syncState.set(id, {
    ...previous,
    status: "running",
    startedAt: new Date().toISOString(),
    message: "正在同步"
  });
}

function setSyncSuccess(id, detail = {}) {
  const source = syncSources.find((item) => item.id === id) || {};
  const state = {
    id,
    status: detail.status || "ok",
    lastSyncAt: new Date().toISOString(),
    nextSyncAt: source.intervalMs ? new Date(Date.now() + source.intervalMs).toISOString() : "",
    message: detail.message || "同步成功",
    detail: omitSyncDetailStateFields(detail)
  };
  syncState.set(id, state);
  return state;
}

function omitSyncDetailStateFields(detail) {
  const { status, message, ...rest } = detail || {};
  return rest;
}

function setSyncError(id, error) {
  const source = syncSources.find((item) => item.id === id) || {};
  const previous = syncState.get(id) || {};
  const state = {
    ...previous,
    id,
    status: "error",
    lastErrorAt: new Date().toISOString(),
    nextSyncAt: source.intervalMs ? new Date(Date.now() + source.intervalMs).toISOString() : "",
    message: error.message || "同步失败",
    detail: previous.detail || {}
  };
  syncState.set(id, state);
  return state;
}

function getSyncStatus() {
  return syncSources.map((source) => ({
    ...source,
    intervalMinutes: Math.round(source.intervalMs / 60000),
    state: syncState.get(source.id) || {
      id: source.id,
      status: "pending",
      message: "等待首次同步",
      detail: {}
    }
  }));
}

async function handleApi(req, res, url) {
  if (url.pathname === "/api/status") {
    const force = url.searchParams.get("refresh") === "1";
    const release = await usitcJson("currentRelease", "status:currentRelease", ttl.status, force);
    setSyncSuccess("htsStatus", {
      release: release?.description || release?.title || release?.name || "USITC HTS",
      count: release ? 1 : 0
    });
    sendJson(res, 200, {
      release,
      source: "USITC HTS",
      sourceUrl: "https://hts.usitc.gov/",
      fetchedAt: new Date().toISOString(),
      cacheEntries: cache.size
    });
    return;
  }

  if (url.pathname === "/api/chapters") {
    sendJson(res, 200, { chapters });
    return;
  }

  if (url.pathname === "/api/sync/status") {
    sendJson(res, 200, {
      autoSync: true,
      serverTime: new Date().toISOString(),
      sources: getSyncStatus()
    });
    return;
  }

  if (url.pathname === "/api/sync/refresh" && req.method === "POST") {
    const source = cleanValue(url.searchParams.get("source") || "all");
    const result = await refreshSyncSource(source, true);
    sendJson(res, 200, {
      ok: true,
      source,
      result,
      sources: getSyncStatus(),
      serverTime: new Date().toISOString()
    });
    return;
  }

  if (url.pathname === "/api/static/section-232-index") {
    const force = url.searchParams.get("refresh") === "1";
    const mappings = await loadSection232Mappings(force);
    sendJson(res, 200, {
      ...mappings,
      source: {
        name: "CBP Section 232 HTS Lists",
        url: mappings.sourceUrl || SECTION_232_FALLBACK_METALS_LIST_URL,
        discoveryUrl: mappings.discoveryUrl,
        discoveryStatus: mappings.discoveryStatus,
        woodProductsSourceUrl: mappings.woodProductsSourceUrl || SECTION_232_WOOD_PRODUCTS_SOURCE_URL,
        fetchedAt: mappings.fetchedAt,
        effectiveNote: mappings.effectiveNote
      }
    });
    return;
  }

  if (url.pathname === "/api/static/cotton-index") {
    const force = url.searchParams.get("refresh") === "1";
    const table = await loadCottonAssessments(force);
    sendJson(res, 200, {
      ...table,
      source: {
        ...(table.source || {}),
        name: "eCFR 7 CFR 1205 Import Assessment Table",
        url: table.source?.url || COTTON_ASSESSMENT_URL,
        fetchedAt: table.fetchedAt
      }
    });
    return;
  }

  if (url.pathname === "/api/static/adcvd-index") {
    const force = url.searchParams.get("refresh") === "1";
    const [dataResult, official] = await Promise.all([
      loadAdCvdData(force).catch((error) => ({
        entries: [],
        updatedAt: "",
        fetchedAt: new Date().toISOString(),
        error: error.message
      })),
      loadAdCvdOfficialStatus(force).catch((error) => ({ error: error.message, officialUrl: ADCVD_OFFICIAL_URL }))
    ]);
    sendJson(res, 200, {
      ...dataResult,
      official,
      source: {
        name: "China AD/CVD HTS dataset",
        csvPath: ADCVD_CSV_PATH,
        workbookPath: ADCVD_SOURCE_XLSX_PATH,
        officialUrl: ADCVD_OFFICIAL_URL,
        updatedAt: dataResult.updatedAt,
        fetchedAt: dataResult.fetchedAt
      }
    });
    return;
  }

  if (url.pathname === "/api/search") {
    const originalQuery = (url.searchParams.get("q") || "").trim();
    if ([...originalQuery].length < 2 && !hasChineseText(originalQuery) && !chineseAliases.has(originalQuery)) {
      sendJson(res, 400, { error: "请输入至少 2 个字符" });
      return;
    }

    const force = url.searchParams.get("refresh") === "1";
    const searchPlan = buildServerSearchPlan(originalQuery);
    const htsDigits = normalizeHtsDigits(originalQuery);
    const prefixExpansion = htsDigits.length >= 4
      ? await searchStaticHtsPrefixRows(htsDigits)
      : null;
    let rows = prefixExpansion
      ? prefixExpansion.rows
      : hasChineseText(originalQuery)
        ? await searchStaticIndexRowsByPlan(searchPlan)
        : await searchHtsRowsByPlan(searchPlan, force);
    if (!rows.length) {
      rows = await findHtsFallbackRows(searchPlan.primaryQuery, force);
    }
    const exactMatches = rows.filter((row) => row.searchMatch?.tier === "exact").length;
    const highRelevance = rows.filter((row) => row.searchMatch?.tier !== "related").length;
    const relatedCandidates = rows.filter((row) => row.searchMatch?.tier === "related").length;
    sendJson(res, 200, {
      originalQuery,
      query: searchPlan.displayQuery,
      translated: searchPlan.aliasMatched || searchPlan.displayQuery !== originalQuery,
      hints: prefixExpansion?.expanded
        ? [
            `已按 ${htsDigits.length} 位父级编码展开`,
            `展示 ${prefixExpansion.total} 个完整 10 位 HTS CODE`,
            ...(prefixExpansion.truncated ? ["结果较多，当前显示前 300 条"] : [])
          ]
        : searchPlan.hints || [],
      matchSummary: { exactMatches, highRelevance, relatedCandidates },
      count: rows.length,
      value: rows
    });
    return;
  }

  if (url.pathname === "/api/rates") {
    const htsno = (url.searchParams.get("htsno") || "").trim();
    const keyword = (url.searchParams.get("keyword") || htsno).trim();
    if (!/^[0-9.]+$/.test(htsno)) {
      sendJson(res, 400, { error: "HTS CODE 格式不正确" });
      return;
    }

    const endpoint = htsno.startsWith("99")
      ? `getRates99?htsno=${encodeURIComponent(htsno)}&keyword=${encodeURIComponent(keyword)}`
      : `getRates?htsno=${encodeURIComponent(htsno)}&keyword=${encodeURIComponent(keyword)}`;
    const data = await usitcJson(endpoint, `rates:${htsno}:${keyword}`, ttl.rates, false);
    const rows = getRows(data);
    sendJson(res, 200, {
      htsno,
      count: rows.length,
      value: normalizeRows(rows)
    });
    return;
  }

  if (url.pathname === "/api/chapter") {
    const chapter = (url.searchParams.get("chapter") || "").padStart(2, "0");
    if (!/^(0[1-9]|[1-9][0-9])$/.test(chapter) || Number(chapter) > 99) {
      sendJson(res, 400, { error: "章节必须是 01-99" });
      return;
    }

    const from = `${chapter}00`;
    const to = chapter === "99" ? "9999" : `${String(Number(chapter) + 1).padStart(2, "0")}00`;
    const force = url.searchParams.get("refresh") === "1";
    const data = await usitcJson(
      `exportList?from=${from}&to=${to}&format=JSON&styles=false`,
      `chapter:${chapter}`,
      ttl.chapter,
      force
    );
    const rows = getRows(data);
    sendJson(res, 200, {
      chapter,
      from,
      to,
      count: rows.length,
      value: normalizeRows(rows)
    });
    return;
  }

  if (url.pathname === "/api/additional-duties") {
    const codes = [...new Set((url.searchParams.get("codes") || "")
      .split(",")
      .map((code) => code.trim())
      .filter((code) => /^99\d{2}\.\d{2}\.\d{2}$/.test(code)))];

    if (!codes.length) {
      sendJson(res, 200, { count: 0, value: [] });
      return;
    }

    const rows = [];
    const policyRules = await loadPolicyRulesSnapshot();
    const supplementalRows = getSupplementalChapter99Rows(policyRules);
    for (const code of codes) {
      const data = await usitcJson(
        `search?keyword=${encodeURIComponent(code)}`,
        `additional:${code}`,
        ttl.rates,
        false
      );
      const match = getRows(data).find((row) => cleanValue(row.htsno) === code);
      if (match) {
        rows.push(match);
      } else {
        const supplemental = getSupplementalChapter99Row(code, supplementalRows);
        if (supplemental) {
          rows.push(supplemental);
        }
      }
    }

    sendJson(res, 200, {
      count: rows.length,
      value: normalizeRows(rows)
    });
    return;
  }

  if (url.pathname === "/api/section-232") {
    const hts = cleanValue(url.searchParams.get("hts"));
    if (!normalizeHtsDigits(hts)) {
      sendJson(res, 400, { error: "HTS CODE 不能为空" });
      return;
    }

    const force = url.searchParams.get("refresh") === "1";
    const [mappings, vehiclePartsMappings] = await Promise.all([
      loadSection232Mappings(force),
      loadVehiclePartsSection232Mappings(force)
    ]);
    const matches = findSection232Matches(hts, mappings, url.searchParams.get("general"), vehiclePartsMappings);
    sendJson(res, 200, {
      hts,
      count: matches.length,
      source: {
        name: "CBP Section 232 HTS Lists",
        url: mappings.sourceUrl || SECTION_232_FALLBACK_METALS_LIST_URL,
        discoveryUrl: mappings.discoveryUrl,
        discoveryStatus: mappings.discoveryStatus,
        fetchedAt: mappings.fetchedAt,
        effectiveNote: mappings.effectiveNote,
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
    });
    return;
  }

  if (url.pathname === "/api/cotton-assessment") {
    const hts = cleanValue(url.searchParams.get("hts"));
    if (!normalizeHtsDigits(hts)) {
      sendJson(res, 400, { error: "HTS CODE 不能为空" });
      return;
    }

    const force = url.searchParams.get("refresh") === "1";
    const table = await loadCottonAssessments(force);
    const match = findCottonAssessment(hts, table);
    sendJson(res, 200, {
      hts,
      count: match ? 1 : 0,
      source: {
        ...(table.source || {}),
        name: "eCFR 7 CFR 1205 Import Assessment Table",
        url: table.source?.url || COTTON_ASSESSMENT_URL,
        fetchedAt: table.fetchedAt
      },
      value: match ? [match] : []
    });
    return;
  }

  if (url.pathname === "/api/adcvd") {
    const hts = cleanValue(url.searchParams.get("hts"));
    if (!normalizeHtsDigits(hts)) {
      sendJson(res, 400, { error: "HTS CODE 不能为空" });
      return;
    }

    const force = url.searchParams.get("refresh") === "1";
    const [data, official] = await Promise.all([
      loadAdCvdData(force).catch(() => null),
      loadAdCvdOfficialStatus(force).catch((error) => ({ error: error.message, officialUrl: ADCVD_OFFICIAL_URL }))
    ]);
    const ita = await readFile(path.join(publicDir, "data", "ita-cases.json"), "utf8")
      .then(JSON.parse).catch(() => null);
    if (ita) ita.cbpStatus = await readFile(path.join(publicDir, "data", "cbp-status.json"), "utf8")
      .then(JSON.parse).catch(() => null);
    const availability = caseSources(data,ita);
    const local = availability.localUnavailable ? [] : findAdCvdMatches(hts,data);
    const matches = addItaCases(hts, local, availability.itaUnavailable ? null : ita);
    sendJson(res, 200, {
      hts,
      count: matches.length,
      ...availability,
      source: {
        name: "中国输美 AD/CVD HTS CODE 整理",
        csvPath: ADCVD_CSV_PATH,
        workbookPath: ADCVD_SOURCE_XLSX_PATH,
        officialUrl: ADCVD_OFFICIAL_URL,
        official,
        updatedAt: data?.updatedAt,
        fetchedAt: data?.fetchedAt
      },
      value: matches
    });
    return;
  }

  if (url.pathname === "/api/translate-description") {
    const text = cleanValue(url.searchParams.get("text"));
    if (!text) {
      sendJson(res, 400, { error: "商品描述不能为空" });
      return;
    }

    const force = url.searchParams.get("refresh") === "1";
    const translation = await translateDescriptionWithFallback(text, force);
    sendJson(res, 200, {
      text,
      translation,
      source: hasChineseText(translation) && !translation.startsWith("中文释义待核") ? "auto" : "local"
    });
    return;
  }

  if (url.pathname === "/api/refresh" && req.method === "POST") {
    cache.clear();
    const result = await refreshSyncSource("all", true);
    const release = await usitcJson("currentRelease", "status:currentRelease", ttl.status, true);
    sendJson(res, 200, {
      ok: true,
      release,
      result,
      cacheEntries: cache.size,
      fetchedAt: new Date().toISOString()
    });
    return;
  }

  sendJson(res, 404, { error: "接口不存在" });
}

async function serveStatic(res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const filePath = path.normalize(path.join(publicDir, safePath));

  if (!filePath.startsWith(publicDir)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) {
      throw new Error("Not a file");
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "content-type": contentTypes[ext] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(await readFile(filePath));
  } catch {
    res.writeHead(302, { location: "/" });
    res.end();
  }
}

async function usitcJson(endpoint, key, ttlMs, force = false) {
  const now = Date.now();
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttlMs) {
    return cached.data;
  }

  const response = await fetch(`${HTS_API_BASE}${endpoint}`, {
    signal: AbortSignal.timeout(endpoint === "currentRelease" ? 25000 : 65000),
    headers: {
      accept: "application/json,text/plain,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });

  if (!response.ok) {
    throw new Error(`USITC request failed: ${response.status} ${response.statusText}`);
  }

  const text = await response.text();
  const data = JSON.parse(text);
  cache.set(key, { time: now, data });
  return data;
}

async function loadSection232Mappings(force = false) {
  const now = Date.now();
  const key = "section232:metals-list";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.section232) {
    return cached.data;
  }

  const source = await discoverSection232Document(force);
  const response = await fetch(source.url, {
    headers: {
      accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });
  if (!response.ok) {
    throw new Error(`CBP Metals HTS List request failed: ${response.status} ${response.statusText}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const documentXml = extractZipEntry(buffer, "word/document.xml").toString("utf8");
  const paragraphs = extractDocxParagraphs(documentXml);
  const mappings = parseSection232Paragraphs(paragraphs);
  mappings.entries = mergeSection232Entries([
    ...(mappings.entries || []),
    ...section232WoodProductEntries
  ]);
  mappings.fetchedAt = new Date().toISOString();
  mappings.sourceUrl = source.url;
  mappings.discoveryUrl = source.discoveryUrl;
  mappings.discoveredAt = source.discoveredAt;
  mappings.discoveryStatus = source.status;
  mappings.woodProductsSourceUrl = SECTION_232_WOOD_PRODUCTS_SOURCE_URL;
  cache.set(key, { time: now, data: mappings });
  return mappings;
}

async function loadVehiclePartsSection232Mappings(force = false) {
  const now = Date.now();
  const key = "section232:vehicle-parts-lists";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.section232) {
    return cached.data;
  }

  try {
    const data = JSON.parse(await readFile(SECTION_232_VEHICLE_PARTS_PATH, "utf8"));
    cache.set(key, { time: now, data });
    return data;
  } catch {
    return { generatedAt: "", lists: [], legacyFallback: true };
  }
}

async function discoverSection232Document(force = false) {
  const now = Date.now();
  const key = "section232:latest-docx";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.section232) {
    return cached.data;
  }

  for (const monitorUrl of SECTION_232_MONITOR_URLS) {
    try {
      const response = await fetch(monitorUrl, {
        headers: {
          accept: "text/html,*/*",
          "user-agent": "HTS-Clearance-Assistant/0.1"
        }
      });
      if (!response.ok) {
        continue;
      }
      const html = await response.text();
      const found = findSection232DocxLink(html, monitorUrl);
      if (found) {
        const data = {
          url: found,
          discoveryUrl: monitorUrl,
          discoveredAt: new Date().toISOString(),
          status: "discovered"
        };
        cache.set(key, { time: now, data });
        return data;
      }
    } catch {
      // Continue to the next monitor URL, then fall back to the known file.
    }
  }

  const fallback = {
    url: SECTION_232_FALLBACK_METALS_LIST_URL,
    discoveryUrl: SECTION_232_MONITOR_URLS[0],
    discoveredAt: new Date().toISOString(),
    status: "fallback"
  };
  cache.set(key, { time: now, data: fallback });
  return fallback;
}

function findSection232DocxLink(html, baseUrl) {
  const links = [...String(html || "").matchAll(/href=["']([^"']+\.docx(?:\?[^"']*)?)["']/gi)]
    .map((match) => absolutizeUrl(match[1], baseUrl))
    .filter((url) => /metals?\s*hts|metals%20hts|hts%20list|hts.list/i.test(url));

  if (links.length) {
    return links[0];
  }

  const fallback = [...String(html || "").matchAll(/https?:\/\/[^\s"'<>]+\.docx/gi)]
    .map((match) => match[0])
    .find((url) => /metals?\s*hts|metals%20hts|hts%20list|hts.list/i.test(url));
  return fallback || "";
}

function absolutizeUrl(value, baseUrl) {
  try {
    return new URL(value, baseUrl).toString();
  } catch {
    return value;
  }
}

async function loadCottonAssessments(force = false) {
  const now = Date.now();
  const key = "cotton:ecfr-assessment-table";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.cottonAssessment) {
    return cached.data;
  }

  const attempts = [];
  const data =
    (await loadCottonAssessmentsFromEcfrApi().catch((error) => {
      attempts.push(`eCFR API: ${error.message}`);
      return null;
    })) ||
    (await loadCottonAssessmentsFromCurrentPage().catch((error) => {
      attempts.push(`eCFR page: ${error.message}`);
      return null;
    }));

  if (!data?.rows?.length) {
    throw new Error(`eCFR Cotton Assessment table returned no rows (${attempts.join("; ") || "no source attempted"})`);
  }

  cache.set(key, { time: now, data });
  return data;
}

async function loadCottonAssessmentsFromEcfrApi() {
  const issueDate = await loadEcfrTitleIssueDate(7);
  const apiUrl = `${ECFR_TITLE_7_XML_API_BASE}/${issueDate}/title-7.xml?part=1205`;
  const response = await fetch(apiUrl, {
    headers: {
      accept: "application/xml,text/xml,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  const xml = await response.text();
  const rows = parseCottonAssessmentTable(xml);
  const data = {
    fetchedAt: new Date().toISOString(),
    rows,
    source: {
      name: "eCFR 7 CFR 1205 Import Assessment Table",
      url: apiUrl,
      pageUrl: COTTON_ASSESSMENT_URL,
      issueDate
    }
  };
  return data;
}

async function loadCottonAssessmentsFromCurrentPage() {
  const response = await fetch(COTTON_ASSESSMENT_URL, {
    headers: {
      accept: "text/html,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const rows = parseCottonAssessmentTable(html);
  return {
    fetchedAt: new Date().toISOString(),
    rows,
    source: {
      name: "eCFR 7 CFR 1205 Import Assessment Table",
      url: COTTON_ASSESSMENT_URL
    }
  };
}

async function loadEcfrTitleIssueDate(titleNumber) {
  const response = await fetch(ECFR_TITLES_API_URL, {
    headers: {
      accept: "application/json,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });
  if (!response.ok) {
    throw new Error(`title issue date request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const title = (data.titles || []).find((item) => Number(item.number) === Number(titleNumber));
  const issueDate = title?.latest_issue_date || title?.up_to_date_as_of || title?.latest_amended_on;
  if (!issueDate) {
    throw new Error(`title ${titleNumber} issue date missing`);
  }
  return issueDate;
}

function parseCottonAssessmentTable(html) {
  const start = html.indexOf("Import Assessment Table");
  if (start < 0) {
    return [];
  }

  const afterStart = html.slice(start);
  const tableEndMatch = /<\/tbody>/i.exec(afterStart);
  const tableHtml = tableEndMatch ? afterStart.slice(0, tableEndMatch.index) : afterStart;
  const rows = [];
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(tableHtml))) {
    const cells = [...rowMatch[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => cleanHtml(cell[1]));
    const hts = normalizeHtsDigits(cells[0]);
    const conversionFactor = Number(cells[1]);
    const centsPerKg = Number(cells[2]);
    if (!hts || !Number.isFinite(centsPerKg)) {
      continue;
    }
    rows.push({
      hts,
      conversionFactor: Number.isFinite(conversionFactor) ? conversionFactor : null,
      centsPerKg,
      usdPerKg: centsPerKg / 100
    });
  }
  return rows;
}

function findCottonAssessment(hts, table) {
  const normalized = normalizeHtsDigits(hts);
  const rows = table.rows || [];
  const exact = rows.find((row) => row.hts === normalized);
  if (exact) {
    return {
      ...exact,
      confidence: "exact",
      source: "eCFR 7 CFR 1205"
    };
  }

  const candidates = rows.filter((row) => row.hts.startsWith(normalized) || normalized.startsWith(row.hts));
  if (!candidates.length) {
    return null;
  }

  const distinctRates = new Set(candidates.map((row) => `${row.conversionFactor}|${row.centsPerKg}`));
  if (distinctRates.size === 1) {
    return {
      ...candidates[0],
      hts: normalized,
      matchedHts: candidates[0].hts,
      confidence: "prefix",
      alternatives: candidates.length,
      source: "eCFR 7 CFR 1205"
    };
  }

  return null;
}

async function loadAdCvdData(force = false) {
  const now = Date.now();
  const key = "adcvd:china-hts-dataset";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.adcvd) {
    return cached.data;
  }

  let entries;
  let updatedAt;
  let retainedPreviousEntries = false;
  try {
    const csv = await readFile(ADCVD_CSV_PATH, "utf8");
    entries = parseCsv(csv).map(normalizeAdCvdRecord).filter(entry => entry.htsDigits);
    updatedAt = (await stat(ADCVD_CSV_PATH)).mtime.toISOString();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  // The external CSV is optional on GitHub Pages and in standalone clones.
  // Retain the full dataset before adding corrections, even for an empty CSV.
  if (!entries?.length) {
    const snapshot = JSON.parse(await readFile(path.join(publicDir, "data", "adcvd.json"), "utf8"));
    if (!snapshot.entries?.length) throw new Error("AD/CVD 匹配数据为空");
    entries = snapshot.entries;
    updatedAt = snapshot.updatedAt;
    retainedPreviousEntries = true;
  }
  const data = {
    entries: withAdCvdScopeUpdates(entries),
    updatedAt,
    retainedPreviousEntries,
    fetchedAt: new Date().toISOString()
  };
  cache.set(key, { time: now, data });
  return data;
}

async function loadAdCvdOfficialStatus(force = false) {
  const now = Date.now();
  const key = "adcvd:official-access-status";
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.adcvd) {
    return cached.data;
  }

  const response = await fetch(ADCVD_OFFICIAL_URL, {
    headers: {
      accept: "text/html,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    }
  });
  if (!response.ok) {
    throw new Error(`ITA ACCESS request failed: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const title = cleanHtml((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "AD/CVD");
  const data = {
    count: 1,
    title,
    officialUrl: ADCVD_OFFICIAL_URL,
    fetchedAt: new Date().toISOString(),
    mode: "official-site-monitor",
    note: "官方 ACCESS 为 Blazor 应用，当前后台监控站点在线状态；HTS 命中仍使用本地整理库。"
  };
  cache.set(key, { time: now, data });
  return data;
}

function normalizeAdCvdRecord(record) {
  const htsCode = cleanValue(record["HTS CODE"]);
  const htsDigits = normalizeHtsDigits(htsCode);
  const aliasRule = findAdCvdHtsAliasRule(htsDigits);
  const reason = cleanValue(record["反倾销缘由描述"]);
  const caseNumbers = extractAdCvdCaseNumbers(reason);
  return {
    htsCode,
    htsDigits,
    htsAliases: aliasRule?.aliases || [],
    htsAliasNote: aliasRule?.note || "",
    category: cleanValue(record["归属类别"]),
    productZh: cleanValue(record["关联的产品名称中文"]),
    productEn: cleanValue(record["关联的产品名称英文"]),
    material: cleanValue(record["产品材质"]),
    usage: cleanValue(record["产品用途概述"]),
    reason,
    caseNumbers,
    orderTypes: extractAdCvdOrderTypes(caseNumbers, reason)
  };
}

function findAdCvdMatches(hts, data) {
  const normalized = normalizeHtsDigits(hts);
  if (!normalized) {
    return [];
  }

  const matches = [];
  const seen = new Set();
  for (const entry of data.entries || []) {
    const matchedHtsDigits = getBestAdCvdMatchedDigits(normalized, entry);
    if (!matchedHtsDigits) {
      continue;
    }

    const key = [
      entry.htsDigits,
      entry.productZh,
      entry.productEn,
      entry.caseNumbers.join("|")
    ].join("::");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    matches.push({
      ...entry,
      matchedHts: formatHtsDigits(matchedHtsDigits),
      matchedHtsDigits,
      matchType: getAdCvdMatchType(normalized, entry.htsDigits, matchedHtsDigits),
      matchLength: matchedHtsDigits.length
    });
  }

  return matches
    .sort((a, b) => b.matchLength - a.matchLength || a.productZh.localeCompare(b.productZh, "zh-CN"))
    .slice(0, normalized.length === 10 ? undefined : 10);
}

function findAdCvdHtsAliasRule(htsDigits) {
  return adCvdHtsAliasRules.find((rule) => rule.source === htsDigits) || null;
}

function getAdCvdComparableDigits(entry) {
  return [
    entry.htsDigits,
    ...(entry.htsAliases || [])
  ].filter(Boolean);
}

function getBestAdCvdMatchedDigits(inputDigits, entry) {
  const matches = getAdCvdComparableDigits(entry)
    .filter((listDigits) => isAdCvdHtsMatch(inputDigits, listDigits))
    .sort((a, b) => b.length - a.length);
  return matches[0] || "";
}

function getAdCvdMatchType(inputDigits, entryDigits, matchedDigits) {
  if (matchedDigits !== entryDigits) {
    return inputDigits === matchedDigits ? "alias-exact" : "alias-prefix";
  }
  if (inputDigits === entryDigits) {
    return "exact";
  }
  return inputDigits.startsWith(entryDigits) ? "prefix" : "broader";
}

function isAdCvdHtsMatch(inputDigits, listDigits) {
  if (listDigits.length < 4) {
    return false;
  }
  return inputDigits === listDigits || inputDigits.startsWith(listDigits) || listDigits.startsWith(inputDigits);
}

function formatHtsDigits(value) {
  const digits = normalizeHtsDigits(value);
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

function extractAdCvdCaseNumbers(value) {
  const matches = String(value || "").match(/\b[AC]-\d{3}-\d{3}\b/g) || [];
  return [...new Set(matches)];
}

function extractAdCvdOrderTypes(caseNumbers, reason) {
  const types = new Set();
  for (const caseNumber of caseNumbers) {
    if (caseNumber.startsWith("A-")) {
      types.add("AD");
    }
    if (caseNumber.startsWith("C-")) {
      types.add("CVD");
    }
  }
  if (/反倾销|倾销|\bAD\b/i.test(reason)) {
    types.add("AD");
  }
  if (/反补贴|补贴|\bCVD\b/i.test(reason)) {
    types.add("CVD");
  }
  return [...types];
}

function parseCsv(text) {
  const rows = parseCsvRows(text);
  if (!rows.length) {
    return [];
  }

  const headers = rows[0].map((header) => header.replace(/^\uFEFF/, "").trim());
  return rows.slice(1)
    .filter((row) => row.some((cell) => cleanValue(cell)))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      if (char === "\"" && next === "\"") {
        field += "\"";
        index += 1;
      } else if (char === "\"") {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === "\"") {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function extractZipEntry(buffer, targetName) {
  const endSignature = 0x06054b50;
  let endOffset = -1;
  for (let offset = buffer.length - 22; offset >= 0; offset -= 1) {
    if (buffer.readUInt32LE(offset) === endSignature) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) {
    throw new Error("无法解析 DOCX ZIP 目录");
  }

  const entryCount = buffer.readUInt16LE(endOffset + 10);
  let directoryOffset = buffer.readUInt32LE(endOffset + 16);
  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(directoryOffset) !== 0x02014b50) {
      throw new Error("DOCX ZIP 中央目录格式异常");
    }
    const compression = buffer.readUInt16LE(directoryOffset + 10);
    const compressedSize = buffer.readUInt32LE(directoryOffset + 20);
    const nameLength = buffer.readUInt16LE(directoryOffset + 28);
    const extraLength = buffer.readUInt16LE(directoryOffset + 30);
    const commentLength = buffer.readUInt16LE(directoryOffset + 32);
    const localOffset = buffer.readUInt32LE(directoryOffset + 42);
    const fileName = buffer.toString("utf8", directoryOffset + 46, directoryOffset + 46 + nameLength);

    if (fileName === targetName) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize);
      if (compression === 0) {
        return compressed;
      }
      if (compression === 8) {
        return inflateRawSync(compressed);
      }
      throw new Error(`不支持的 DOCX 压缩方式：${compression}`);
    }

    directoryOffset += 46 + nameLength + extraLength + commentLength;
  }

  throw new Error(`DOCX 内未找到 ${targetName}`);
}

function extractDocxParagraphs(xml) {
  return [...xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)]
    .map((match) => decodeDocxText(match[0]))
    .map((text) => text.replace(/[ \u00a0]+/g, " ").replace(/\t+/g, "\t").trim())
    .filter(Boolean);
}

function decodeDocxText(xml) {
  return decodeXmlEntities(
    xml
      .replace(/<w:tab\s*\/>/g, "\t")
      .replace(/<w:br\s*\/>/g, "\n")
      .replace(/<[^>]+>/g, "")
  );
}

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function parseSection232Paragraphs(paragraphs) {
  const entries = [];
  let currentChapter99Codes = [];
  let currentHeadingContext = "";
  let currentContext = "";
  let effectiveNote = "";

  for (const paragraph of paragraphs) {
    if (!effectiveNote && /Effective\s+June\s+8,\s+2026/i.test(paragraph)) {
      effectiveNote = paragraph;
    }

    const heading = parseSection232Heading(paragraph);
    if (heading) {
      currentChapter99Codes = heading.codes;
      currentHeadingContext = heading.context;
      currentContext = heading.context;
      continue;
    }
    if (!currentChapter99Codes.length) {
      continue;
    }

    const codes = extractChapterOneToNinetySevenCodes(paragraph);
    if (!codes.length) {
      if (paragraph.length < 140 && /articles|classifications|aluminum|steel|copper/i.test(paragraph)) {
        currentContext = [currentHeadingContext, paragraph.replace(/:$/, "")]
          .filter(Boolean)
          .join(" — ");
      }
      continue;
    }

    for (const code of codes) {
      for (const chapter99 of currentChapter99Codes) {
        entries.push({
          chapter99,
          hts: normalizeHtsDigits(code),
          displayHts: code,
          context: currentContext || currentHeadingContext || "Section 232 metals list",
          headingGroup: currentChapter99Codes.join("|")
        });
      }
    }
  }

  entries.sort((a, b) => b.hts.length - a.hts.length || a.chapter99.localeCompare(b.chapter99));
  return {
    fetchedAt: "",
    effectiveNote: effectiveNote || "CBP Metals HTS List",
    entries
  };
}

function mergeSection232Entries(entries = []) {
  const merged = new Map();
  for (const entry of entries) {
    const chapter99 = cleanValue(entry.chapter99);
    const hts = normalizeHtsDigits(entry.hts || entry.displayHts);
    if (!chapter99 || !hts) {
      continue;
    }
    const key = `${chapter99}|${hts}`;
    merged.set(key, {
      ...entry,
      chapter99,
      hts,
      displayHts: entry.displayHts || formatHtsDigits(hts)
    });
  }
  return [...merged.values()]
    .sort((a, b) => b.hts.length - a.hts.length || a.chapter99.localeCompare(b.chapter99));
}

function parseSection232Heading(paragraph) {
  const text = String(paragraph || "").trim();
  if (!/^9903\.\d{2}\.\d{2}\b/.test(text)) {
    return null;
  }

  const prefix = text.match(/^((?:9903\.\d{2}\.\d{2})(?:\s*(?:,|and|&|\/)\s*9903\.\d{2}\.\d{2})*)/i);
  if (!prefix) {
    return null;
  }
  const codes = [...prefix[1].matchAll(/9903\.\d{2}\.\d{2}/g)]
    .map((match) => match[0])
    .filter(isSection232Chapter99);
  if (!codes.length) {
    return null;
  }

  const context = text
    .slice(prefix[0].length)
    .replace(/^\s*:?\s*/, "")
    .replace(/:$/, "")
    .trim();
  return { codes: [...new Set(codes)], context };
}

function extractChapterOneToNinetySevenCodes(text) {
  const candidates = [...text.matchAll(/\b\d{4}(?:\.\d{2}){0,2}(?:\.\d{2,4})?\b/g)]
    .map((match) => match[0])
    .filter((code) => {
      const digits = normalizeHtsDigits(code);
      if (digits.length < 4 || digits.startsWith("99")) {
        return false;
      }
      const chapter = Number(digits.slice(0, 2));
      return chapter >= 1 && chapter <= 97;
    });

  const looksLikeCodeList = text.includes("\t") || candidates.length > 1 || /^\d{4}(?:\.|\s|$)/.test(text.trim());
  return looksLikeCodeList ? [...new Set(candidates)] : [];
}

function findSection232Matches(hts, mappings, generalRateText = "", vehiclePartsMappings = {}) {
  const normalized = normalizeHtsDigits(hts);
  if (!normalized) {
    return [];
  }

  const vehicleMatches = buildVehiclePartsSection232Matches(hts, normalized, vehiclePartsMappings);
  const metalCandidates = selectSection232MetalCandidates(hts, mappings.entries, generalRateText);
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
      material: classifySection232Material(candidate.entry),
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

function buildVehiclePartsSection232Matches(hts, normalized = normalizeHtsDigits(hts), mappings = {}) {
  const lists = mappings.lists || [];
  const matchedLists = new Map(lists
    .filter((list) => (list.codes || []).some((entry) => {
      const code = normalizeHtsDigits(entry.hts || entry.displayHts || entry);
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
        const code = normalizeHtsDigits(entry.hts || entry.displayHts || entry);
        return code && (normalized.startsWith(code) || code.startsWith(normalized));
      })
      .sort((a, b) => normalizeHtsDigits(b.hts || b).length - normalizeHtsDigits(a.hts || a).length);
    const matchedCode = matchingCodes[0];
    const displayMatch = matchedCode?.displayHts || matchedCode?.hts || hts;
    const normalizedMatch = normalizeHtsDigits(matchedCode?.hts || matchedCode || normalized);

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

function isSection232Chapter99(code) {
  return /^(9903\.(76|80|81|82|83|84|85)\.\d{2}|9903\.(94\.05|94\.06|74\.08))$/.test(code);
}

function classifySection232Material(entry) {
  const text = `${entry.context || ""} ${entry.chapter99 || ""}`.toLowerCase();
  if (/^9903\.76\./.test(entry.chapter99 || "") || /wood|timber|lumber|upholstered/i.test(text)) {
    return {
      code: "wood-products",
      label: "木制品",
      shortLabel: "木制品",
      detailLabel: /upholstered/i.test(text) ? "软包木框家具" : "木制品"
    };
  }
  const hasDerivative = /derivative/.test(text);
  const hasAluminum = /aluminum|aluminium/.test(text);
  const hasSteel = /steel/.test(text);
  const hasCopper = /copper/.test(text);

  if (hasAluminum && hasSteel && hasCopper) {
    return {
      code: "mixed-metal",
      label: "铝/钢/铜制品",
      shortLabel: "混合金属",
      detailLabel: hasDerivative ? "衍生铝/钢/铜制品" : "铝/钢/铜制品"
    };
  }
  if (hasAluminum && hasSteel) {
    return {
      code: "aluminum-steel",
      label: "铝/钢制品",
      shortLabel: "铝/钢",
      detailLabel: hasDerivative ? "衍生铝/钢制品" : "铝/钢制品"
    };
  }
  if (hasAluminum) {
    return {
      code: hasDerivative ? "derivative-aluminum" : "aluminum",
      label: hasDerivative ? "衍生铝制品" : "铝制品",
      shortLabel: hasDerivative ? "衍生铝" : "铝",
      detailLabel: hasDerivative ? "衍生铝制品" : "铝制品"
    };
  }
  if (hasSteel) {
    return {
      code: hasDerivative ? "derivative-steel" : "steel",
      label: hasDerivative ? "衍生钢铁制品" : "钢铁制品",
      shortLabel: hasDerivative ? "衍生钢铁" : "钢铁",
      detailLabel: hasDerivative ? "衍生钢铁制品" : "钢铁制品"
    };
  }
  if (hasCopper) {
    return {
      code: hasDerivative ? "derivative-copper" : "copper",
      label: hasDerivative ? "衍生铜制品" : "铜制品",
      shortLabel: hasDerivative ? "衍生铜" : "铜",
      detailLabel: hasDerivative ? "衍生铜制品" : "铜制品"
    };
  }
  return {
    code: "metal-unspecified",
    label: "金属制品",
    shortLabel: "金属",
    detailLabel: "金属制品"
  };
}

function rankSection232Match(entry, baseRate) {
  if (isCountrySpecificSection232(entry)) {
    return -100;
  }

  if (entry.chapter99 === "9903.82.08" && (baseRate == null || baseRate < 10)) {
    return -20;
  }
  if (entry.chapter99 === "9903.82.11" && (baseRate == null || baseRate < 15)) {
    return -20;
  }
  if (entry.chapter99 === "9903.82.07" && baseRate != null && baseRate >= 10) {
    return -20;
  }
  if (entry.chapter99 === "9903.82.10" && baseRate != null && baseRate >= 15) {
    return -20;
  }

  const ranks = new Map([
    ["9903.76.02", 100],
    ["9903.76.03", 100],
    ["9903.76.04", 5],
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

function isCountrySpecificSection232(entry) {
  if (["9903.82.04", "9903.82.05", "9903.85.67", "9903.85.68"].includes(entry.chapter99)) {
    return true;
  }
  const text = `${entry.chapter99} ${entry.context}`.toLowerCase();
  return /united kingdom|european union|japan|russia|russian|argentina|australia|brazil|canada|mexico|general note 3\(b\)/i.test(text);
}

function parseSimplePercent(value) {
  const match = String(value || "").match(/(\d+(?:\.\d+)?)\s*%/);
  return match ? Number(match[1]) : null;
}

function normalizeHtsDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function expandQuery(query) {
  const direct = chineseAliases.get(query);
  if (direct) {
    return direct;
  }

  if (!/[\u3400-\u9fff]/.test(query)) {
    return query;
  }

  const matches = [];
  for (const [term, english] of chineseAliases.entries()) {
    if (query.includes(term)) {
      matches.push(english);
    }
  }
  return matches.length ? [...new Set(matches)].join(" ") : query;
}

function buildServerSearchPlan(query) {
  const originalQuery = cleanValue(query);
  const normalizedQuery = normalizeSearchText(originalQuery);
  const digits = normalizeHtsDigits(originalQuery);

  if (digits.length >= 4 || !hasChineseText(originalQuery)) {
    return {
      originalQuery,
      primaryQuery: originalQuery,
      queries: [originalQuery],
      displayQuery: originalQuery,
      aliasMatched: false,
      plan: {
        terms: splitSearchTerms(normalizedQuery),
        chineseTerms: hasChineseText(originalQuery) ? [normalizedQuery] : [],
        chapterBoosts: new Set(),
        prefixBoosts: [],
        requireAllTerms: !digits,
        minimumMatches: 1
      }
    };
  }

  const catalogPlan = buildChineseSearchPlan(originalQuery);
  const legacyExpanded = expandQuery(originalQuery);
  const legacyTerms = !catalogPlan.aliasMatched && legacyExpanded !== originalQuery ? splitSearchTerms(legacyExpanded) : [];
  const terms = [
    ...new Set([
      ...(catalogPlan.terms || []),
      ...legacyTerms.map(normalizeSearchText)
    ].filter(Boolean))
  ];
  const chineseTerms = [
    ...new Set([
      ...(catalogPlan.chineseTerms || []),
      normalizedQuery
    ].filter(Boolean))
  ];
  const queries = buildServerSearchQueries(terms, originalQuery);
  return {
    originalQuery,
    primaryQuery: queries[0] || originalQuery,
    queries,
    displayQuery: terms.length ? terms.slice(0, 6).join(" / ") : originalQuery,
    aliasMatched: catalogPlan.aliasMatched || legacyTerms.length > 0,
    hints: catalogPlan.hints || [],
    plan: {
      ...catalogPlan,
      aliasMatched: catalogPlan.aliasMatched || legacyTerms.length > 0,
      terms,
      chineseTerms,
      requireAllTerms: false,
      minimumMatches: 1
    }
  };
}

function buildServerSearchQueries(terms, originalQuery) {
  const queries = [];
  for (const term of terms) {
    if (term && !queries.includes(term)) {
      queries.push(term);
    }
  }
  const compact = terms.slice(0, 4).join(" ").trim();
  if (compact && !queries.includes(compact)) {
    queries.unshift(compact);
  }
  if (!queries.length) {
    queries.push(originalQuery);
  }
  return queries.slice(0, 10);
}

async function searchHtsRowsByPlan(searchPlan, force = false) {
  const rowsByKey = new Map();

  for (const query of searchPlan.queries) {
    const data = await usitcJson(
      `search?keyword=${encodeURIComponent(query)}`,
      `search:${query}`,
      ttl.search,
      force
    );
    const rows = await normalizeSearchRows(getRows(data), query, force);
    for (const row of rows) {
      const key = `${row.htsno}|${row.description}|${row.general}`;
      if (!rowsByKey.has(key)) {
        rowsByKey.set(key, row);
      }
    }
  }

  const rows = [...rowsByKey.values()];
  if (!rows.length) {
    return [];
  }

  return rankRowsBySearchPlan(rows, searchPlan.plan).slice(0, 300);
}

async function searchStaticIndexRowsByPlan(searchPlan) {
  const indexPath = path.join(publicDir, "data", "hts-search-index.json");
  const data = JSON.parse(await readFile(indexPath, "utf8"));
  return rankHtsSearchCandidates(
    buildClassificationCandidates(data.value || []),
    searchPlan.plan,
    { limit: 300 }
  ).map((item) => item.row);
}

function buildServerSearchCandidates(rows) {
  return buildClassificationCandidates(rows);
}

function rankRowsBySearchPlan(rows, plan) {
  return rankHtsSearchCandidates(
    buildServerSearchCandidates(rows),
    plan,
    { limit: 300 }
  ).map((item) => item.row);
}

function scoreServerSearchCandidate(candidate, plan) {
  const row = candidate.row;
  const ownHaystack = normalizeSearchText(`${row.htsno || ""} ${candidate.ownText || ""}`);
  const parentHaystack = normalizeSearchText(candidate.parentText || "");
  const descriptionHaystack = normalizeSearchText(candidate.ownText || "");
  let score = 0;
  let matches = 0;
  let directMatches = 0;

  for (const term of plan.terms || []) {
    let termScore = scoreSearchTerm(ownHaystack, term);
    if (termScore <= 0 && !hasNegativeSearchContext(parentHaystack, term)) {
      termScore = Math.floor(scoreSearchTerm(parentHaystack, term) * 0.35);
    }
    if (termScore > 0) {
      score += staticDescriptionStartsWithTermServer(descriptionHaystack, term) ? termScore + 60 : termScore;
      matches += 1;
      directMatches += 1;
    } else if (plan.requireAllTerms) {
      return 0;
    }
  }

  for (const term of plan.chineseTerms || []) {
    const termScore = scoreSearchTerm(ownHaystack, term) || Math.floor(scoreSearchTerm(parentHaystack, term) * 0.35);
    if (termScore > 0) {
      score += termScore + 15;
      matches += 1;
    }
  }

  const relatedMatches = scoreServerCandidateTerms(candidate, plan.relatedTerms || []);
  const materialMatches = scoreServerCandidateTerms(candidate, plan.materialTerms || []);
  if (relatedMatches.count) {
    score += Math.round(relatedMatches.score * 0.75) + 35;
    matches += relatedMatches.count;
  }
  if (materialMatches.count) {
    score += Math.round(materialMatches.score * 0.5) + 30;
    matches += materialMatches.count;
  }
  if (plan.hasProductMatch && directMatches === 0 && relatedMatches.count === 0) {
    return 0;
  }
  if (plan.hasProductMatch && directMatches === 0 && relatedMatches.count > 0 && plan.materialTerms?.length && materialMatches.count === 0) {
    return 0;
  }
  if (!matches || matches < (plan.minimumMatches || 1)) {
    return 0;
  }

  const ownTermMatches = (plan.terms || []).filter((term) => scoreSearchTerm(ownHaystack, term) > 0).length;
  if (ownTermMatches >= 2) {
    score += 45 + ownTermMatches * 15;
  }

  const htsDigits = normalizeHtsDigits(row.htsno);
  if (htsDigits && plan.chapterBoosts?.has(htsDigits.slice(0, 2))) {
    score += 80;
  }
  for (const prefix of plan.prefixBoosts || []) {
    if (htsDigits.startsWith(prefix)) {
      score += prefix.length >= 6 ? 260 : prefix.length >= 4 ? 170 : 90;
    }
  }

  return score + scoreSearchSpecificity(row, plan) - scoreServerAccessoryPenalty(row, plan);
}

async function searchStaticHtsPrefixRows(digits) {
  const chapterPath = path.join(publicDir, "data", "chapters", `${digits.slice(0, 2)}.json`);
  const data = JSON.parse(await readFile(chapterPath, "utf8"));
  return expandHtsPrefixRows(expandChapter91StatisticalRows(data.value || []), digits, { limit: 300 });
}

function scoreServerCandidateTerms(candidate, terms) {
  const ownHaystack = normalizeSearchText(`${candidate.row.htsno || ""} ${candidate.ownText || ""}`);
  const parentHaystack = normalizeSearchText(candidate.parentText || "");
  let score = 0;
  let count = 0;
  for (const term of terms) {
    let termScore = scoreSearchTerm(ownHaystack, term);
    if (termScore <= 0 && !hasNegativeSearchContext(parentHaystack, term)) {
      termScore = Math.floor(scoreSearchTerm(parentHaystack, term) * 0.35);
    }
    if (termScore > 0) {
      score += termScore;
      count += 1;
    }
  }
  return { score, count };
}

function scoreServerSearchRow(row, plan) {
  const haystack = normalizeSearchText(`${row.htsno || ""} ${row.description || ""} ${row.descriptionZh || ""}`);
  const description = normalizeSearchText(`${row.description || ""} ${row.descriptionZh || ""}`);
  let score = 0;
  let matches = 0;

  for (const term of plan.terms || []) {
    const termScore = scoreSearchTerm(haystack, term);
    if (termScore > 0) {
      score += staticDescriptionStartsWithTermServer(description, term) ? termScore + 60 : termScore;
      matches += 1;
    } else if (plan.requireAllTerms) {
      return 0;
    }
  }

  for (const term of plan.chineseTerms || []) {
    const termScore = scoreSearchTerm(haystack, term);
    if (termScore > 0) {
      score += termScore + 15;
      matches += 1;
    }
  }

  if (!matches || matches < (plan.minimumMatches || 1)) {
    return 0;
  }

  const ownTermMatches = (plan.terms || []).filter((term) => scoreSearchTerm(haystack, term) > 0).length;
  if (ownTermMatches >= 2) {
    score += 45 + ownTermMatches * 15;
  }

  const htsDigits = normalizeHtsDigits(row.htsno);
  if (htsDigits && plan.chapterBoosts?.has(htsDigits.slice(0, 2))) {
    score += 80;
  }
  for (const prefix of plan.prefixBoosts || []) {
    if (htsDigits.startsWith(prefix)) {
      score += prefix.length >= 6 ? 260 : prefix.length >= 4 ? 170 : 90;
    }
  }

  return score + scoreSearchSpecificity(row, plan) - scoreServerAccessoryPenalty(row, plan);
}

function scoreServerAccessoryPenalty(row, plan) {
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

function scoreSearchTerm(haystack, term) {
  const normalized = normalizeSearchText(term);
  if (!normalized) {
    return 0;
  }
  if (hasChineseText(normalized)) {
    return haystack.includes(normalized) ? 40 : 0;
  }
  const pattern = escapeRegExp(normalized).replace(/\s+/g, "\\s+");
  const boundaryPattern = new RegExp(`(^|[^a-z0-9])${pattern}([^a-z0-9]|$)`, "i");
  if (boundaryPattern.test(haystack)) {
    return 20 + Math.min(35, normalized.length);
  }
  return normalized.length >= 4 && haystack.includes(normalized) ? 8 : 0;
}

function hasNegativeSearchContext(haystack, term) {
  const normalized = normalizeSearchText(term);
  if (!normalized || hasChineseText(normalized)) {
    return false;
  }
  const pattern = escapeRegExp(normalized).replace(/\s+/g, "\\s+");
  return new RegExp(`\\b(?:except|excluding|exclude|other\\s+than|not)\\b[^.;:]{0,90}${pattern}`, "i").test(haystack);
}

function staticDescriptionStartsWithTermServer(description, term) {
  const normalized = normalizeSearchText(term);
  if (!normalized) {
    return false;
  }
  if (hasChineseText(normalized)) {
    return description.startsWith(normalized);
  }
  const pattern = escapeRegExp(normalized).replace(/\s+/g, "\\s+");
  return new RegExp(`^${pattern}([^a-z0-9]|$)`, "i").test(description);
}

function splitSearchTerms(value) {
  return String(value || "")
    .split(/[\s,，;；/、|]+/)
    .map((term) => term.trim())
    .filter(Boolean);
}

function normalizeSearchText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[，。；：、（）【】]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function longestTermLength(terms) {
  return Math.max(0, ...terms.map((term) => [...String(term || "")].length));
}

function normalizeRows(rows) {
  const normalized = applyRowInheritance(rows.map((row) => {
    const description = cleanHtml(row.description);
    const footnotes = normalizeFootnotes(row.footnotes);
    const additionalDuties = cleanHtml(row.additionalDuties || row.addiitionalDuties);
    return {
      htsno: cleanValue(row.htsno),
      statisticalSuffix: cleanValue(row.statisticalSuffix),
      description,
      descriptionEn: description,
      descriptionZh: translateDescription(description),
      indent: Number(row.indent || 0),
      units: normalizeUnits(row.units),
      general: cleanHtml(row.general),
      special: cleanHtml(row.special),
      other: cleanHtml(row.other),
      additionalDuties,
      additionalDutyCodes: extractAdditionalDutyCodes(footnotes, additionalDuties),
      quotaQuantity: cleanHtml(row.quotaQuantity),
      effectivePeriod: cleanHtml(row.effectivePeriod),
      footnotes,
      superior: row.superior === true || row.superior === "true",
      unique: row.unique === true || row.unique === "true",
      status: cleanValue(row.status)
    };
  }));
  return expandChapter91StatisticalRows(normalized.map(applyKnownAdditionalDutyOverrides));
}

function getSupplementalChapter99Rows(policyRules = {}) {
  const byCode = new Map();
  for (const row of [...(policyRules.supplementalChapter99Rows || []), ...forcedLabor301SupplementalRows]) {
    if (row?.htsno) {
      byCode.set(cleanValue(row.htsno), row);
    }
  }
  return [...byCode.values()];
}

function getSupplementalChapter99Row(code, supplementalRows = forcedLabor301SupplementalRows) {
  return supplementalRows.find((row) => cleanValue(row.htsno) === cleanValue(code)) || null;
}

async function normalizeSearchRows(rows, query, force = false) {
  const normalized = normalizeRows(rows);
  const parentContextCache = new Map();

  for (const row of normalized) {
    if (!needsParentContext(row)) {
      continue;
    }

    const parentQueries = getParentContextQueries(row.htsno || query);
    for (const parentQuery of parentQueries) {
      let parentRows = parentContextCache.get(parentQuery);
      if (!parentRows) {
        const parentData = await usitcJson(
          `search?keyword=${encodeURIComponent(parentQuery)}`,
          `search:${parentQuery}`,
          ttl.search,
          force
        );
        parentRows = normalizeRows(getRows(parentData));
        parentContextCache.set(parentQuery, parentRows);
      }

      const parent = findBestParentContext(row, parentRows);
      if (parent) {
        mergeInheritedFields(row, parent);
        break;
      }
    }
  }

  return rankSearchRows(normalized);
}

async function findHtsFallbackRows(query, force = false) {
  const digits = normalizeHtsDigits(query);
  if (digits.length < 4) {
    return [];
  }

  const chapter = digits.slice(0, 2);
  if (!/^(0[1-9]|[1-9][0-9])$/.test(chapter) || Number(chapter) > 99) {
    return [];
  }

  const from = `${chapter}00`;
  const to = chapter === "99" ? "9999" : `${String(Number(chapter) + 1).padStart(2, "0")}00`;
  const data = await usitcJson(
    `exportList?from=${from}&to=${to}&format=JSON&styles=false`,
    `chapter:${chapter}`,
    ttl.chapter,
    force
  );
  const rows = normalizeRows(getRows(data)).filter((row) => row.htsno);

  const exact = rows.filter((row) => normalizeHtsDigits(row.htsno) === digits);
  if (exact.length) {
    return exact;
  }

  const parentMatches = rows.filter((row) => {
    const rowDigits = normalizeHtsDigits(row.htsno);
    return rowDigits && digits.startsWith(rowDigits);
  });
  if (parentMatches.length) {
    const bestLength = Math.max(...parentMatches.map((row) => normalizeHtsDigits(row.htsno).length));
    return parentMatches.filter((row) => normalizeHtsDigits(row.htsno).length === bestLength);
  }

  const childMatches = rows.filter((row) => {
    const rowDigits = normalizeHtsDigits(row.htsno);
    return rowDigits && rowDigits.startsWith(digits);
  });
  if (childMatches.length) {
    const bestLength = Math.min(...childMatches.map((row) => normalizeHtsDigits(row.htsno).length));
    return childMatches
      .filter((row) => normalizeHtsDigits(row.htsno).length === bestLength)
      .slice(0, 50);
  }

  return [];
}

function rankSearchRows(rows) {
  return [...rows].sort((a, b) => scoreSearchSpecificity(b) - scoreSearchSpecificity(a) || String(a.htsno || "").localeCompare(String(b.htsno || "")));
}

function scoreSearchSpecificity(row, plan = {}) {
  const digits = normalizeHtsDigits(row.htsno);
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

function applyRowInheritance(rows) {
  const stack = [];
  return rows.map((row) => {
    const indent = Number(row.indent || 0);
    while (stack.length && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    const parent = [...stack].reverse().find((candidate) => hasInheritableDutyFields(candidate));
    if (parent && needsInheritedDutyFields(row)) {
      mergeInheritedFields(row, parent);
    }
    stack.push(row);
    return row;
  });
}

function needsParentContext(row) {
  const digits = normalizeHtsDigits(row.htsno);
  return digits.length >= 8 && needsInheritedDutyFields(row);
}

function needsInheritedDutyFields(row) {
  return !row.general || !row.special && !row.other || !(row.additionalDutyCodes || []).length;
}

function hasInheritableDutyFields(row) {
  return Boolean(row.general || row.special || row.other || (row.additionalDutyCodes || []).length);
}

function getParentContextQueries(value) {
  const digits = normalizeHtsDigits(value);
  const lengths = [8, 6, 4].filter((length) => digits.length > length);
  return [...new Set(lengths.map((length) => digits.slice(0, length)))];
}

function findBestParentContext(row, parentRows) {
  const childDigits = normalizeHtsDigits(row.htsno);
  return parentRows
    .filter((candidate) => {
      const parentDigits = normalizeHtsDigits(candidate.htsno);
      return parentDigits && parentDigits.length < childDigits.length && childDigits.startsWith(parentDigits) && hasInheritableDutyFields(candidate);
    })
    .sort((a, b) => normalizeHtsDigits(b.htsno).length - normalizeHtsDigits(a.htsno).length)[0];
}

function mergeInheritedFields(row, parent) {
  const inheritedFields = new Set(row.inheritedFields || []);
  for (const field of ["general", "special", "other", "additionalDuties", "quotaQuantity", "effectivePeriod"]) {
    if (!row[field] && parent[field]) {
      row[field] = parent[field];
      inheritedFields.add(field);
    }
  }

  const inheritedCodes = parent.additionalDutyCodes || [];
  if (inheritedCodes.length) {
    row.additionalDutyCodes = [...new Set([...(row.additionalDutyCodes || []), ...inheritedCodes])];
    inheritedFields.add("additionalDutyCodes");
  }

  if (!(row.footnotes || []).length && (parent.footnotes || []).length) {
    row.footnotes = parent.footnotes.map((note) => ({ ...note, inheritedFrom: parent.htsno }));
    inheritedFields.add("footnotes");
  }

  if (inheritedFields.size) {
    row.inheritedFrom = row.inheritedFrom || parent.htsno;
    row.inheritedFields = [...inheritedFields];
  }
  return row;
}

// USITC China Tariffs and Chapter 99 exclusion headings list these exact
// suffixes explicitly; avoid broad parent inheritance or missing exclusions.
const knownAdditionalDutyCodeOverrides = new Map([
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

function applyKnownAdditionalDutyOverrides(row) {
  const hts = normalizeHtsDigits(row.htsno);
  const values = new Set(row.additionalDutyCodes || []);
  applyChina301Note20gAdjustments(hts, values);
  row.additionalDutyCodes = [...values];

  const allowedCodes = knownAdditionalDutyCodeOverrides.get(hts);
  if (!allowedCodes) {
    return row;
  }

  const nonChinaCodes = (row.additionalDutyCodes || []).filter((code) => !isChina301DutyCode(code));
  row.additionalDutyCodes = [...new Set([...nonChinaCodes, ...allowedCodes])];
  return row;
}

function applyChina301Note20gAdjustments(hts, values) {
  const digits = normalizeHtsDigits(hts);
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

function isChina301DutyCode(code) {
  return /^9903\.(?:88|91|92)\.\d{2}$/.test(String(code || ""));
}

function normalizeUnits(units) {
  if (Array.isArray(units)) {
    return units.filter(Boolean).map(cleanHtml);
  }
  const unit = cleanHtml(units);
  return unit ? [unit] : [];
}

function extractAdditionalDutyCodes(footnotes, additionalDuties) {
  const source = [
    additionalDuties,
    ...footnotes.map((note) => note.value)
  ].join(" ");
  const matches = source.match(/\b99\d{2}\.\d{2}\.\d{2}\b/g) || [];
  return [...new Set(matches)];
}

function translateDescription(description) {
  const text = cleanValue(description);
  if (!text) {
    return "";
  }

  const shortTranslation = translateShortClassification(text);
  if (shortTranslation) {
    return shortTranslation;
  }

  const exact = exactDescriptionTranslations.get(text.replace(/\s+/g, " "));
  if (exact) {
    return exact;
  }

  let translated = text;
  for (const { pattern, chinese } of phraseTranslationEntries) {
    translated = translated.replace(pattern, chinese);
  }

  translated = cleanupTranslatedDescription(translated);

  if (translated === text) {
    return text;
  }

  return translated;
}

function buildPhraseTranslationEntries() {
  const entries = new Map();
  const addEntry = (english, chinese) => {
    const normalizedEnglish = normalizeTranslationKey(english);
    const normalizedChinese = cleanValue(chinese);
    if (!normalizedEnglish || !normalizedChinese || normalizedEnglish.replace(/[^a-z0-9]/gi, "").length < 3) {
      return;
    }

    const mapKey = normalizedEnglish.toLowerCase();
    if (!entries.has(mapKey)) {
      entries.set(mapKey, {
        english: normalizedEnglish,
        chinese: normalizedChinese
      });
    }
  };

  for (const [english, chinese] of phraseTranslations) {
    addEntry(english, chinese);
  }

  for (const entry of chineseSearchCatalog) {
    const chinese = entry?.terms?.[0] || "";
    for (const query of entry?.queries || []) {
      addEntry(query, chinese);
    }
  }

  return [...entries.values()]
    .sort((a, b) => b.english.length - a.english.length)
    .map((entry) => ({
      ...entry,
      pattern: buildPhrasePattern(entry.english)
    }));
}

function buildPhrasePattern(english) {
  const escaped = escapeRegExp(english).replace(/\s+/g, "\\s+");
  const prefix = /^[A-Za-z0-9]/.test(english) ? "\\b" : "";
  const suffix = /[A-Za-z0-9]$/.test(english) ? "\\b" : "";
  return new RegExp(`${prefix}${escaped}${suffix}`, "gi");
}

function normalizeTranslationKey(value) {
  return String(value || "")
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanupTranslatedDescription(value) {
  const normalized = cleanValue(value)
    .replace(/;/g, "；")
    .replace(/:/g, "：")
    .replace(/\s*,\s*/g, "，")
    .replace(/(\d)，(\d{3}\b)/g, "$1,$2")
    .replace(/\((\d+[A-Z]?)\)/gi, "（$1）")
    .replace(/\s*([，；：、])\s*/g, "$1")
    .replace(/（\s*/g, "（")
    .replace(/\s*）/g, "）")
    .replace(/\bkg\b/gi, "千克")
    .replace(/\bg\b/gi, "克")
    .replace(/\bmm\b/gi, "毫米")
    .replace(/\bcm\b/gi, "厘米")
    .replace(/\bmeters\b/gi, "米")
    .replace(/\bmeter\b/gi, "米")
    .replace(/\bliters\b/gi, "升")
    .replace(/\bliter\b/gi, "升")
    .replace(/\bthan\b/gi, "")
    .replace(/([\u3400-\u9fff）])\s+and\s+([\u3400-\u9fff（])/gi, "$1及$2")
    .replace(/([\u3400-\u9fff）])\s+or\s+([\u3400-\u9fff（])/gi, "$1或$2")
    .replace(/\bFor\s+([\u3400-\u9fff])/gi, "供$1")
    .replace(/([\u3400-\u9fff])\s+for\s+([\u3400-\u9fff])/gi, "$1供$2")
    .replace(/重量为\s*(\d+(?:\.\d+)?)\s*千克\s*及以上但低于\s*(\d+(?:\.\d+)?)\s*千克\s*每件/g, "每件重量$1千克及以上但低于$2千克")
    .replace(/重量为\s*(\d+(?:\.\d+)?)\s*千克\s*及以上\s*每件/g, "每件重量$1千克及以上")
    .replace(/重量低于\s*(\d+(?:\.\d+)?)\s*千克\s*每件/g, "每件重量低于$1千克")
    .replace(/重量不超过\s*(\d+(?:\.\d+)?)\s*克\s*每件/g, "每件重量不超过$1克")
    .replace(/重量为\s*(\d+(?:\.\d+)?)\s*克\s*及以上但低于\s*(\d+(?:\.\d+)?)\s*克\s*每件/g, "每件重量$1克及以上但低于$2克")
    .replace(/重量为\s*(\d+(?:\.\d+)?)\s*克\s*及以上\s*每件/g, "每件重量$1克及以上")
    .replace(/重量低于\s*(\d+(?:\.\d+)?)\s*克\s*每件/g, "每件重量低于$1克")
    .replace(/不超过\s*(\d+(?:\.\d+)?)\s*千克\s*每件/g, "每件不超过$1千克")
    .replace(/低于\s*(\d+(?:\.\d+)?)\s*千克\s*每件/g, "每件低于$1千克")
    .replace(/\bof\s+the\s+/gi, "")
    .replace(/\bthe\s+/gi, "")
    .replace(/([\u3400-\u9fff])\s+([\u3400-\u9fff])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

  return normalized
    .replace(/\s*([，；：、])\s*/g, "$1")
    .replace(/([\u3400-\u9fff])\s+([\u3400-\u9fff])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

function translateShortClassification(text) {
  const normalized = text.replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  const shortTerms = new Map([
    ["Men's", "男式"],
    ["Women's", "女式"],
    ["Boys'", "男童"],
    ["Girls'", "女童"],
    ["Children's", "儿童"],
    ["Infants'", "婴幼儿"]
  ]);

  const match = normalized.match(/^(Men's|Women's|Boys'|Girls'|Children's|Infants')(?:\s*\(([^)]+)\))?$/i);
  if (!match) {
    return "";
  }

  const label = [...shortTerms.entries()]
    .find(([english]) => english.toLowerCase() === match[1].toLowerCase())?.[1];
  if (!label) {
    return "";
  }

  return match[2] ? `${label}（${match[2]}）` : label;
}

async function enrichDescriptionTranslations(rows, force = false) {
  const descriptions = [...new Set(rows
    .map((row) => cleanValue(row.description))
    .filter(Boolean))];
  const translated = new Map();
  const pending = [];

  for (const description of descriptions) {
    const exact = translateShortClassification(description) || exactDescriptionTranslations.get(description.replace(/\s+/g, " "));
    if (exact) {
      translated.set(description, exact);
      continue;
    }

    const cached = getCachedTranslation(description, force);
    if (cached) {
      translated.set(description, cached);
      continue;
    }

    pending.push(description);
  }

  const onlineTranslations = await translateBatchOnline(pending, force);
  for (const description of pending) {
    const online = onlineTranslations.get(description);
    if (hasChineseText(online)) {
      translated.set(description, online);
      setCachedTranslation(description, online);
      continue;
    }

    const local = translateDescription(description);
    translated.set(description, hasChineseText(local) ? local : `中文释义待核：${description}`);
  }

  for (const row of rows) {
    const description = cleanValue(row.description);
    if (translated.has(description)) {
      row.descriptionZh = translated.get(description);
    }
  }
  return rows;
}

async function translateBatchOnline(descriptions, force = false) {
  const translated = new Map();
  const chunks = [];
  let current = [];
  let currentLength = 0;

  for (const description of descriptions) {
    const nextLength = currentLength + description.length + 32;
    if (current.length && (current.length >= 3 || nextLength > 900)) {
      chunks.push(current);
      current = [];
      currentLength = 0;
    }
    current.push(description);
    currentLength += description.length + 32;
  }
  if (current.length) {
    chunks.push(current);
  }

  await mapLimit(chunks, 2, async (chunk) => {
    const chunkTranslations = await translateChunkOnline(chunk, force);
    for (const [description, translation] of chunkTranslations.entries()) {
      translated.set(description, translation);
    }
  });

  return translated;
}

async function translateChunkOnline(descriptions, force = false) {
  const delimiter = "@@HTS_TRANSLATE_SPLIT@@";
  const translated = new Map();
  if (!descriptions.length) {
    return translated;
  }

  try {
    const joined = descriptions.join(`\n${delimiter}\n`);
    const joinedTranslation = await translateOnline(joined, force);
    const parts = joinedTranslation
      .split(new RegExp(`\\s*${escapeRegExp(delimiter)}\\s*`, "g"))
      .map(normalizeChineseTranslation);

    if (parts.length === descriptions.length) {
      descriptions.forEach((description, index) => translated.set(description, parts[index]));
      return translated;
    }
  } catch {
    // Fall back to per-item translation below.
  }

  await mapLimit(descriptions, 2, async (description) => {
    try {
      const single = await translateOnline(description, force);
      if (hasChineseText(single)) {
        translated.set(description, single);
      }
    } catch {
      // Fall back to local phrase translation below.
    }
  });

  if (descriptions.every((description) => translated.has(description))) {
    return translated;
  }

  for (const description of descriptions) {
    if (translated.has(description)) {
      continue;
    }
    const local = translateDescription(description);
    translated.set(description, hasChineseText(local) ? local : "");
  }
  return translated;
}

async function translateDescriptionWithFallback(description, force = false) {
  const text = cleanValue(description);
  if (!text) {
    return "";
  }

  const exact = translateShortClassification(text) || exactDescriptionTranslations.get(text.replace(/\s+/g, " "));
  if (exact) {
    return exact;
  }

  const local = translateDescription(text);
  try {
    const online = await translateOnline(text, force);
    if (hasChineseText(online)) {
      return normalizeChineseTranslation(online);
    }
  } catch {
    // Keep the app usable when the translation helper is unreachable.
  }

  return hasChineseText(local) ? local : `中文释义待核：${text}`;
}

async function translateOnline(text, force = false) {
  const normalized = cleanValue(text);
  const key = `translate:zh-CN:${normalized}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (!force && cached && now - cached.time < ttl.translation) {
    return cached.data;
  }

  const params = new URLSearchParams({
    q: normalized,
    langpair: "en|zh-CN"
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const response = await fetch(`${TRANSLATE_API_BASE}?${params}`, {
    headers: {
      accept: "application/json,text/plain,*/*",
      "user-agent": "HTS-Clearance-Assistant/0.1"
    },
    signal: controller.signal
  }).finally(() => clearTimeout(timeout));
  if (!response.ok) {
    throw new Error(`Translation request failed: ${response.status} ${response.statusText}`);
  }

  const data = JSON.parse(await response.text());
  const translated = data?.responseData?.translatedText || "";
  const cleaned = normalizeChineseTranslation(translated);
  cache.set(key, { time: now, data: cleaned });
  return cleaned;
}

function getCachedTranslation(text, force = false) {
  const normalized = cleanValue(text);
  const cached = cache.get(`translate:zh-CN:${normalized}`);
  if (!force && cached && Date.now() - cached.time < ttl.translation) {
    return cached.data;
  }
  return "";
}

function setCachedTranslation(text, translation) {
  const normalized = cleanValue(text);
  const cleaned = normalizeChineseTranslation(translation);
  if (normalized && cleaned) {
    cache.set(`translate:zh-CN:${normalized}`, { time: Date.now(), data: cleaned });
  }
}

function normalizeChineseTranslation(value) {
  return cleanupTranslatedDescription(value);
}

function hasChineseText(value) {
  return /[\u3400-\u9fff]/.test(String(value || ""));
}

async function mapLimit(items, limit, worker) {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index];
      index += 1;
      await worker(item);
    }
  });
  await Promise.all(workers);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getRows(data) {
  if (Array.isArray(data)) {
    return data;
  }
  if (Array.isArray(data?.value)) {
    return data.value;
  }
  return [];
}

function normalizeFootnotes(footnotes) {
  if (!Array.isArray(footnotes)) {
    return [];
  }

  return footnotes
    .filter(Boolean)
    .map((note) => ({
      columns: Array.isArray(note.columns) ? note.columns.join(", ") : cleanValue(note.columns),
      marker: cleanValue(note.marker),
      value: cleanHtml(note.value),
      type: cleanValue(note.type)
    }));
}

function cleanHtml(value) {
  return cleanValue(value)
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/Â¢/g, "¢")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanValue(value) {
  return value == null ? "" : String(value).replace(/Â¢/g, "¢").trim();
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendText(res, status, payload) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(payload);
}
