import { china301Note20gSeatingOverrides } from "./note20g.js";
import { transfers } from "../public/hts-transfers.js";
import { readFileSync } from "node:fs";
import { isUsableChineseDescription } from "../public/description-helper.js";

const readDefault = name => JSON.parse(readFileSync(new URL("../public/data/" + name + ".json", import.meta.url), "utf8"));
const digits = code => String(code || "").replace(/\D/g, "");
const unique = values => [...new Set(values)].sort();
const validDate = value => Boolean(value) && Number.isFinite(Date.parse(value));

// A missing link is a review item, not proof a historical classification is invalid.
export function inspectSources(manifest, now = Date.now(), read = readDefault) {
  const checks = {};
  const record = (id, summary, invalid = [], unmatched = [], warning = "") => {
    checks[id] = { summary, warning, invalid: invalid.length, unmatched: unique(unmatched) };
  };
  const rows = read("hts-search-index").value;
  const prefixes = new Set(rows.flatMap(r => [4, 6, 8, 10].map(n => digits(r.htsno).slice(0, n))));
  const absent = codes => unique(codes.filter(code => !prefixes.has(code)));
  const chapter = read("chapter99").value;
  const headings = new Set(chapter.map(r => r.htsno).filter(Boolean));
  const release = manifest.release?.description;
  record("htsStatus", (release || "缺失版本") + " · " + manifest.chapters.length + " 章 · " + rows.length + " 条可检索记录",
    [!release, rows.length !== manifest.counts.searchRows, !validDate(manifest.htsFetchedAt)].filter(Boolean));
  record("chapter99", headings.size + " 个有编号税项，已核对章节副本",
    [JSON.stringify(chapter) !== JSON.stringify(read("chapters/99").value), !headings.size].filter(Boolean));
  const tariff = read("china-tariffs-301");
  const tariffMissing = tariff.entries.filter(r => !headings.has(r.chapter99) || !tariff.byHts[r.hts]?.includes(r.chapter99));
  const exceptions = new Map(china301Note20gSeatingOverrides.flatMap(r => r.exclude.map(h => [h, r.code])));
  const gaps = [], excluded = [];
  for (const row of rows) {
    const h = digits(row.htsno), skip = exceptions.get(h);
    const actual = row.additionalDutyCodes || [];
    const expected = [8,10].flatMap(n => tariff.byHts[h.slice(0,n)] || []);
    if (skip && expected.includes(skip) && !actual.includes(skip)) excluded.push(row.htsno);
    if ((skip && actual.includes(skip)) || expected.some(c => c !== skip && !actual.includes(c))) gaps.push(row.htsno);
  }
  record("chinaTariffs301", tariff.entries.length + " 条映射 · 注释 20(g) 列明例外 " + excluded.length + " 行 · 未解释差异 " + gaps.length + " 行",
    tariffMissing, absent(tariff.entries.map(r => r.hts)), gaps.length ? "需结合 Chapter 99 注释检查差异" : "");
  checks.chinaTariffs301.differences = gaps;
  checks.chinaTariffs301.excluded = excluded;
  const policy = read("policy-rules");
  const badDate = rule => !validDate(rule.effectiveFrom) || (rule.effectiveTo &&
    (!validDate(rule.effectiveTo) || Date.parse(rule.effectiveTo) <= Date.parse(rule.effectiveFrom)));
  const ended = r => Date.parse(r.effectiveTo) <= now;
  const expired = policy.rules.filter(ended);
  record("policyRules", policy.rules.length + " 条规则 · 历史截止 " + expired.length + " 条 · 候选公告 " + policy.candidates.length + " 条",
    policy.rules.filter(r => badDate(r) || !headings.has(r.code) || !Number.isFinite(r.rate) || (ended(r) && r.status === "active")),
    [], policy.sources.some(s => s.status !== "ok") ? "部分公告源读取失败" : policy.alerts.length ? "有候选公告待复核" : "");
  const base = read("forced-labor-301");
  const exclusion = read("forced-labor-exemptions");
  const cn = policy.rules.find(r => r.country === "China" && r.code === exclusion.baseDutyCode);
  record("forcedLabor301", "对照 CBP 公告、政策规则和排除表的中国税项及税率",
    [!cn, cn?.rate !== base.rate, cn?.rate !== exclusion.baseDutyRate, cn?.code !== base.chapter99Rows[0]?.htsno,
      !policy.sources.some(s => s.detail?.chinaCode === cn?.code && s.detail?.chinaRate === cn?.rate)].filter(Boolean));
  const rules = Object.values(exclusion.rules);
  record("forcedLaborExemptions", rules.length + " 项排除 · 已到期 " + rules.filter(ended).length + " 项",
    rules.filter(r => badDate(r) || (ended(r) && r.status === "active") || !headings.has(r.code)),
    absent(rules.flatMap(r => r.codes.map(digits))));
  const annex = read("annex-ii-official");
  const historic = policy.rules.find(r => r.code === "9903.03.01");
  record("section122", "历史附件 " + Object.keys(annex.rows).length + " 行 · 本地独有 " +
    annex.comparison.removed.length + " 项 · 原表独有 " + annex.comparison.added.length + " 项",
    historic && validDate(historic.effectiveTo) ? [] : ["date"], absent(read("section122-exclusions").codes));
  checks.section122.through = historic?.effectiveTo;
  const metals = read("section232"), vehicles = read("section232-vehicle-parts").lists;
  const metalGaps = absent(metals.entries.map(r => r.hts));
  const carGaps = absent(vehicles.flatMap(v => v.codes.map(r => r.hts)));
  record("section232", "主表待核 " + metalGaps.length + " 个编码 · 车辆待核 " + carGaps.length + " 个编码",
    [...metals.entries.filter(r => !headings.has(r.chapter99)), ...vehicles.filter(v =>
      !headings.has(v.chapter99) || !headings.has(v.zeroDutyChapter99) || !Number.isFinite(v.rate))],
    [...metalGaps, ...carGaps], [metals, ...vehicles].some(v => v.discoveryStatus !== "discovered") ? "清单发现状态需复核" : "");
  const cotton = read("cotton");
  record("cotton", "eCFR 版本 " + cotton.source.issueDate + " · 核对税号及美分、美元换算",
    cotton.rows.filter(r => !Number.isFinite(r.usdPerKg) || !Number.isFinite(r.centsPerKg) || r.usdPerKg < 0 ||
      Math.abs(r.centsPerKg / 100 - r.usdPerKg) > 0.0000001), absent(cotton.rows.map(r => r.hts)));
  const ad = read("adcvd"), ita = read("ita-cases");
  const noHts = ita.withoutHts || [];
  record("adcvdOfficial", "ITA 候选 " + ita.candidateCount + " 个 · 列有税号 " + ita.cases.length +
    " 个 · 未列税号 " + noHts.length + " 个 · 未取得案件页 " + (ita.candidateCount - ita.cases.length - noHts.length) + " 个",
    ad.official?.error || !ad.official?.title ? ["access"] : [], [], "未验证所有案件状态和保证金率");
  checks.adcvdOfficial.withoutHts = noHts.map(r => ({id:r.case, product:r.product}));
  const aliases = unique(ad.entries.filter(r => !prefixes.has(r.htsDigits) && r.htsAliases?.some(a => prefixes.has(a))).map(r=>r.htsDigits));
  record("adcvdLocal", "按原始编码及前缀核对 · 其中 " + aliases.length + " 项另有可查别名",
    ad.entries.filter(r => !r.caseNumbers?.length || !r.htsDigits), absent(ad.entries.map(r => r.htsDigits)));
  for (const [id, key, expected] of [["epaFlags","epa-flags",["EP3","EP5"]],["fdaFlags","fda-flags",["FD1","FD2","FD3","FD4"]]]) {
    const data = read(key), codes = Object.keys(data.codes);
    record(id, expected.join(" / ") + " · 核对编码位数、标记及源表日期",
      [...expected.filter(flag => !validDate(data.flags[flag]?.datasetDate) || !data.flags[flag]?.count),
       ...codes.filter(c => !/^(?!00)\d{8}(?:\d{2})?$/.test(c) || !data.codes[c].length ||
        data.codes[c].some(r => !expected.includes(r.flag)))], absent(codes), "第三方逐码数据，官方说明仅供交叉核对");
  }
  const translations = read("translations");
  record("translations", "英文原文与中文格式检查，不代表逐条人工审校",
    Object.entries(translations.values).filter(([key, text]) => !isUsableChineseDescription(text, key)));
  // Same-parent numbers are research aids only, never duty or flag matches.
  const children = new Map();
  for (const row of rows) {
    const h = digits(row.htsno);
    if (h.length !== 10) continue;
    const parent = h.slice(0, 8);
    if (!children.has(parent)) children.set(parent, new Set());
    children.get(parent).add(h);
  }
  for (const id of ["section232","adcvdLocal","fdaFlags","epaFlags"]) {
    const audit = checks[id];
    audit.review = audit.unmatched.map(code => ({
      transfer: transfers.find(t => t.previous === code && t.current.every(h => prefixes.has(h))),
      code, siblings: code.length === 10 ? [...(children.get(code.slice(0,8)) || [])] : [],
      ...(id === "adcvdLocal" ? {cases: unique(ad.entries.filter(e=>e.htsDigits===code).flatMap(e=>e.caseNumbers))} : {})
    }));
  }
  // Link current ITA numbers to their original case for review only.
  const listed = new Map(ita.cases.map(r => [r.case,r]));
  for (const item of checks.adcvdLocal.review) {
    if (item.code.length < 6) continue;
    item.related = item.cases.flatMap(id => {
      const entry = listed.get(id);
      if (!entry) return [];
      const active = entry.codes.filter(c => c.startsWith(item.code.slice(0,6)) && prefixes.has(c));
      return active.length ? [{id, active:unique(active), retained:Boolean(entry.retained)}] : [];
    });
  }
  const found = checks.adcvdLocal.review.filter(r => r.related?.length).length;
  checks.adcvdLocal.summary += " · 同案同六位子目有线索 " + found + " 项";
  const legacy = checks.fdaFlags.review.find(r => r.code === "1901108500");
  if (legacy) {
    const flags = read("fda-flags").codes;
    const current = [...prefixes].filter(h => h.length === 10 && h.startsWith("190110"));
    const hits = current.filter(k => flags[k]?.some(r => r.flag === "FD4")).length;
    legacy.archive = "https://www.usitc.gov/publications/docs/tata/hts/bychapter/0600c19.pdf#page=5";
    legacy.note = "历史税号，未确认直接后续号。现行 1901.10 下 " + current.length +
      " 个十位税号中 " + hits + " 个在第三方表独立列有 FD4。";
  }
  checks.policyRules.notices = policy.alerts.filter(a => a.severity === "info").map(a=>({title:a.message, url:a.sourceUrl, date:a.publicationDate}));
  for (const id of ["section232","adcvdLocal","fdaFlags","epaFlags"]) {
    const a = checks[id], n = a.review.filter(r => r.transfer).length;
    if (n) a.summary += " · 已查明换号 " + n + " 项，适用范围待核";
  }
  return checks;
}
