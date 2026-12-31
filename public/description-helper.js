const htsDescriptionOverrides = new Map([
  [
    "8443310000",
    "可连接自动数据处理设备或网络，并能执行打印、复印或传真传输中两项或多项功能的机器。"
  ],
  [
    "8524911000",
    "平板显示模组，但第8528.59、8528.69、8528.72及8528.73子目所列平板显示模组除外。"
  ],
  [
    "1704905200",
    "根据《美国协调关税税则》总注释15的描述并按其规定申报的糖食。"
  ],
  [
    "8501",
    "电动机和发电机（不包括发电机组）："
  ],
  [
    "850152",
    "输出功率超过750瓦但不超过75千瓦："
  ],
  [
    "8501524000",
    "输出功率超过750瓦但不超过14.92千瓦。"
  ]
]);

// Match full English descriptions so amended wording re-enters translation review.
const englishDescriptionOverrides = new Map([
  ["dust collection and air purification equipment", "除尘及空气净化设备"],
  ["filtering or purifying machinery and apparatus for gases", "气体过滤或净化机械及装置"],
  ["other plates, sheets, film, foil and strip, of plastics", "其他塑料板、片、膜、箔及扁条"],
  ["sacks and bags (including cones)", "袋及包（包括锥形袋）"],
  ["of polymers of ethylene", "乙烯聚合物制"],
  ["of other plastics", "其他塑料制"],
  ["other machines and mechanical appliances", "其他机器及机械器具"],
  ["other printers, copying machines and facsimile machines, whether or not combined", "其他打印机、复印机及传真机，不论是否组合"],
  ["mechanical appliances (whether or not hand operated) for projecting, dispersing or spraying liquids or powders; fire extinguishers, whether or not charged; spray guns and similar appliances; steam or sand blasting machines and similar jet projecting machines; parts thereof",
    "喷射、散布或喷雾液体或粉末的机械器具（不论是否手动）、灭火器（不论是否装药）、喷枪及类似器具、蒸汽喷射机、喷砂机及类似喷射机械，以及上述产品的零件"],
  ["handtools of the following kinds and base metal parts thereof: spades, shovels, mattocks, picks, hoes, forks and rakes; axes, bill hooks and similar hewing tools; secateurs and pruners of any kind; scythes, sickles, hay knives, hedge shears, timber wedges and other tools of a kind used in agriculture, horticulture or forestry",
    "下列手工工具及其贱金属零件：锹、铲、鹤嘴锄、镐、锄、叉及耙，斧、钩镰及类似砍伐工具，各种修枝剪，大镰刀、小镰刀、切草刀、绿篱剪、劈木楔及其他农业、园艺或林业用工具"],
  ["spades and shovels, and parts thereof", "锹、铲及其零件"],
  ["mattocks, picks, hoes and rakes, and parts thereof", "鹤嘴锄、镐、锄、耙及其零件"],
  ["mattocks and picks, and parts thereof", "鹤嘴锄、镐及其零件"],
  ["axes, bill hooks and similar hewing tools, and parts thereof", "斧、钩镰及类似砍伐工具及其零件"],
  ["axes and adzes, and parts thereof", "斧、锛及其零件"],
  ["secateurs and similar one-handed pruners and shears (including poultry shears), and parts thereof", "修枝剪及类似的单手修枝剪和剪刀（包括家禽剪）及其零件"],
  ["hedge shears, two-handed pruning shears and similar two-handed shears, and parts thereof", "绿篱剪、双手修枝剪及类似双手剪刀及其零件"],
  ["other handtools of a kind used in agriculture, horticulture or forestry, and parts thereof", "其他农业、园艺或林业用手工工具及其零件"],
  ["grass shears, and parts thereof", "草剪及其零件"],
  ["forks, and parts thereof", "叉及其零件"],
  [
    "machines which perform two or more of the functions of printing, copying or facsimile transmission, capable of connecting to an automatic data processing machine or to a network",
    "可连接自动数据处理设备或网络，并能执行打印、复印或传真传输中两项或多项功能的机器。"
  ],
  [
    "flat panel display modules, other than flat panel display modules for articles of subheadings 8528.59, 8528.69, 8528.72 and 8528.73",
    "平板显示模组，但第8528.59、8528.69、8528.72及8528.73子目所列平板显示模组除外。"
  ],
  [
    "sugar confectionery (including white chocolate), not containing cocoa",
    "糖食（包括白巧克力），不含可可。"
  ],
  [
    "described in general note 15 of the tariff schedule and entered pursuant to its provisions",
    "根据《美国协调关税税则》总注释15的描述并按其规定申报。"
  ],
  [
    "tricycles, scooters, pedal cars and similar wheeled toys; dollsʼ carriages; dolls, other toys; reduced-scale (“scaleˮ) models and similar recreational models, working or not; puzzles of all kinds; parts and accessories thereof",
    "三轮车、踏板车、脚踏汽车及类似带轮玩具；玩偶车；玩偶及其他玩具；缩小比例模型及类似娱乐模型（无论是否可工作）；各类拼图；以及上述商品的零件和附件。"
  ],
  [
    "under 3 years of age",
    "适用于3岁以下儿童。"
  ],
  [
    "3 to 12 years of age",
    "适用于3至12岁儿童。"
  ],
  [
    "electric motors and generators (excluding generating sets)",
    "电动机和发电机（不包括发电机组）："
  ],
  [
    "other alternating-current motors, multiphase",
    "其他多相交流电动机："
  ],
  [
    "other ac motors, multi-phase",
    "其他多相交流电动机："
  ],
  [
    "other ac motors, single-phase",
    "其他单相交流电动机："
  ],
  [
    "of an output exceeding 750 w but not exceeding 75 kw",
    "输出功率超过750瓦但不超过75千瓦："
  ],
  [
    "exceeding 750 w but not exceeding 14.92 kw",
    "输出功率超过750瓦但不超过14.92千瓦。"
  ],
  [
    "brushless",
    "无刷式。"
  ],
  [
    "electrically operated",
    "电动式："
  ],
  [
    "with opto-electronic display only",
    "仅带光电显示器。"
  ],
  [
    "dairy",
    "乳用："
  ],
  [
    "live bovine animals",
    "活牛科动物："
  ],
  [
    "apparatus",
    "装置"
  ],
  [
    "battery",
    "电池"
  ],
  [
    "movement",
    "机芯"
  ],
  [
    "movement and case",
    "机芯及表壳"
  ],
  [
    "windshield wipers",
    "挡风玻璃雨刮器"
  ],
  [
    "windshields",
    "挡风玻璃"
  ],
  [
    "wild",
    "野生"
  ],
  [
    "wild blueberries",
    "野生蓝莓"
  ],
  [
    "wild rice",
    "野生稻米"
  ],
  [
    "wild rye",
    "野黑麦"
  ],
  [
    "wind turbine hubs",
    "风力涡轮机轮毂"
  ],
  [
    "winding wire",
    "绕组线"
  ],
  [
    "wire",
    "线材"
  ],
  [
    "wire bars",
    "线锭"
  ],
  [
    "wired glass",
    "夹丝玻璃"
  ],
  [
    "wired sheets",
    "夹丝玻璃板"
  ],
  [
    "wirewound",
    "绕线式"
  ],
  [
    "with fittings",
    "带接头"
  ]
]);

const allowedEnglishTokens = new Set([
  "ac",
  "ad",
  "cif",
  "cfr",
  "dc",
  "dvd",
  "fda",
  "hts",
  "htsus",
  "lcd",
  "led",
  "nesoi",
  "oled",
  "rom",
  "usb"
]);

export function normalizeDescriptionHts(value) {
  return String(value || "").replace(/\D/g, "");
}

export function getExactDescriptionZh(row = {}) {
  const hts = normalizeDescriptionHts(row.htsno);
  if (htsDescriptionOverrides.has(hts)) {
    return htsDescriptionOverrides.get(hts);
  }

  const description = normalizeEnglishDescription(row.description || row.descriptionEn);
  return englishDescriptionOverrides.get(description) || "";
}

export function getDeterministicDescriptionZh(row = {}) {
  const description = String(row.description || row.descriptionEn || "").replace(/\s+/g, " ").trim();
  if (!description || !isChemicalLikeDescription(description)) {
    return "";
  }

  const normalized = description
    .replace(/\bCAS Nos?\.\s*/gi, "CAS号 ")
    .replace(/\bpercent by weight\b/gi, "重量百分比")
    .replace(/\bnot (?:more than|over)\b/gi, "不超过")
    .replace(/\bnot less than\b/gi, "不少于")
    .replace(/\b(?:more than|over)\b/gi, "超过")
    .replace(/\bcontaining\b/gi, "含有")
    .replace(/\bmixtures?\b/gi, "混合物")
    .replace(/\(provided (?:for )?in subn?heading ([\d.]+)\)/gi, "（归入子目 $1）")
    .replace(/\(provided (?:for )?in heading ([\d.]+)\)/gi, "（归入品目 $1）")
    .replace(/\s+([,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  return `化学品/专用化合物：${normalized}`;
}

// Allow only a parenthesized scientific name also present in this HTS fragment.
// Ordinary English parentheticals (e.g. "China clay") must still be translated.
const genera = new Set((
  "Abies Acer Aesculus Albizia Alnus Anguilla Aningeria Anisoptera Anoplopoma Araucaria Aristichthys Aucoumea Auricularia Betula " +
  "Cajanus Calophyllum Capsicum Caranx Carassius Carthamus Carya Castanea Cedrela Ceiba Chamaecyparis Channa Chenopodium Cichorium Colocasia Cololabis Corylus Coryphaena Ctenopharyngodon Cucurbita Cyprinus " +
  "Decapterus Dicentrarchus Digitaria Dioscorea Dipterocarpus Dipteryx Dissostichus Dromaius Durio Dyera Engraulis Entandrophragma Eucalyptus Euphausia Euthynnus Fagus Fraxinus " +
  "Haliotis Hippoglossus Homarus Hoplostethus Hucho Hymenaea Hypophthalmichthys Juglans Kalopanax Katsuwonus Khaya Lactuca Larix Lates Lentinus Lippia Liriodendron Lithodes Lophius " +
  "Mallotus Mangifera Melanogrammus Mentha Merluccius Momordica Myroxylon Nephrops Ochroma Octopus Oncorhynchus Ophiodon Oreochromis Palaquium Pampus Panulirus Paralithodes Paulownia " +
  "Phaseolus Picea Pinus Pisum Platanus Pleurogrammus Pleuronectes Pollachius Populus Prunus Psetta Pseudotsuga Pterocarpus Pyrus Quercus Rachycentron Rastrelliger Reinhardtius Rhopilema Robinia " +
  "Salmo Sarda Sardinella Schizolobium Scomberomorus Sechium Sequoia Shorea Siliqua Silurus Solea Sprattus Squalus Strombus Swietenia Tectona Terminalia Theragra Thuja Thunnus Tilia Tinca Trachurus Tremella Trifolium Triplochiton Tsuga Tuber Ulmus Urophycis Vaccinium Vigna Virola Xanthosoma Xiphias"
).split(" "));

export function isUsableChineseDescription(value, english = "") {
  const text = String(value || "").trim();
  if (
    !/[\u3400-\u9fff]/.test(text)
    || /中文(?:释义|辅助|说明)(?:生成中|待(?:核|完善|校核))/.test(text)
    || /\b(?:generating|generator|sets?)\b/i.test(text)
  ) {
    return false;
  }

  // A generic label can erase the only identifying parent of an "Other" leaf.
  if (english && /^(?:其[他它余]|其[他它]的)[：:。.]?$/.test(text) &&
      !/^other\s*[:.]?$/i.test(english.trim())) return false;

  const chineseCount = (text.match(/[\u3400-\u9fff]/g) || []).length;
  // Only the source-bound, reproducible chemical format may retain English prose.
  if (text.startsWith("化学品/专用化合物：")) {
    return Boolean(english) && text === getDeterministicDescriptionZh({description:english});
  }

  const prose = text
    .replace(/^[IVXLCDM]+[.]\s*/,(part)=>english.startsWith(part.trim()) ? "" : part)
    .replace(/[（(]\s*(([A-Z][a-z]+) (?:spp\.?|[a-z]+))\s*[)）]/g,
    (match, name, genus) => genera.has(genus) && english.includes(name) ? "" : match);
  const englishWords = prose.match(/[A-Za-z][A-Za-z-]{1,}/g) || [];
  const unexplainedWords = englishWords.filter((word) => !allowedEnglishTokens.has(word.toLowerCase()));
  return unexplainedWords.length === 0 && chineseCount >= 1;
}

export function getPreferredDescriptionZh(row = {}) {
  const exact = getExactDescriptionZh(row);
  if (exact) {
    return exact;
  }

  const candidate = String(row.descriptionZh || "").trim();
  if (isUsableChineseDescription(candidate, row.description || row.descriptionEn || "")) {
    return candidate;
  }

  return getDeterministicDescriptionZh(row);
}

function isChemicalLikeDescription(description) {
  const text = String(description || "");
  if (/\bCAS\s+Nos?\./i.test(text)) {
    return true;
  }
  const chemicalTerms = text.match(/\b(?:acid|amine|amide|azole|benz|bromo|carbam|chloride|chloro|cyano|diox|ester|ethyl|fluoro|hydroxy|methoxy|methyl|oxide|phenoxy|phenyl|phosph|propyl|sulfate|sulfide|sulfon|thiaz|triazo|yl)\b/gi) || [];
  return chemicalTerms.length >= 2 && /\(provided (?:for )?in subn?heading [\d.]+\)/i.test(text);
}

export function buildClassificationCandidates(rows = []) {
  const stack = [];
  return rows.map((row) => {
    const indent = Number(row.indent || 0);
    while (stack.length && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }

    const generatedPath = stack.map(({ indent: _indent, ...item }) => ({ ...item }));
    const classificationPath = Array.isArray(row.classificationPath)
      ? row.classificationPath.map(({ classificationPath: _nestedPath, ...item }) => ({ ...item }))
      : generatedPath;
    const rowWithContext = {
      ...row,
      classificationPath
    };
    const ownText = `${row.description || ""} ${row.descriptionZh || ""}`;
    const parentText = classificationPath
      .map((item) => `${item.htsno || ""} ${item.description || ""} ${item.descriptionZh || ""}`)
      .join(" ");
    const searchText = `${row.htsno || ""} ${parentText} ${ownText}`;

    if (ownText.trim()) {
      stack.push({
        indent,
        htsno: row.htsno || "",
        description: row.description || "",
        descriptionZh: getPreferredDescriptionZh(row)
      });
    }

    return {
      row: rowWithContext,
      ownText,
      parentText,
      searchText
    };
  });
}

export function expandHtsPrefixRows(rows = [], value, { limit = 300 } = {}) {
  const prefix = normalizeDescriptionHts(value);
  const candidates = buildClassificationCandidates(rows).map((candidate) => candidate.row);
  const exact = candidates.filter((row) => normalizeDescriptionHts(row.htsno) === prefix);
  if (prefix.length >= 10) {
    return {
      rows: exact.slice(0, limit),
      total: exact.length,
      expanded: false,
      truncated: exact.length > limit
    };
  }

  const descendants = candidates.filter((row) => {
    const digits = normalizeDescriptionHts(row.htsno);
    return digits.length === 10 && digits.startsWith(prefix);
  });
  if (descendants.length) {
    return {
      rows: descendants.slice(0, limit),
      total: descendants.length,
      expanded: true,
      truncated: descendants.length > limit
    };
  }

  const fallbackChildren = candidates.filter((row) => {
    const digits = normalizeDescriptionHts(row.htsno);
    return digits.length > prefix.length && digits.startsWith(prefix);
  });
  const deepestLength = Math.max(0, ...fallbackChildren.map((row) => normalizeDescriptionHts(row.htsno).length));
  const fallback = deepestLength
    ? fallbackChildren.filter((row) => normalizeDescriptionHts(row.htsno).length === deepestLength)
    : exact;
  return {
    rows: fallback.slice(0, limit),
    total: fallback.length,
    expanded: fallbackChildren.length > 0,
    truncated: fallback.length > limit
  };
}

function normalizeEnglishDescription(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[.;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
