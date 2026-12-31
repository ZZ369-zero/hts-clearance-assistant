import { reviewLegacyCodes } from "../public/adcvd-index.js";
import { flagAudit, flagGroups } from "../public/flag-evidence.js";
import { latestReference } from "../public/case-review.js";
import { depositAudit } from "../public/deposit-review.js";
import { scopeAudit } from "../public/adcvd-evidence.js";
import { noticeFor, dispositionFor } from "../public/notice-hts.js";
import { china301Note20gSeatingOverrides } from "./note20g.js";
import { transfers, caseTransfers } from "../public/hts-transfers.js";
import { readFileSync } from "node:fs";
import { isUsableChineseDescription } from "../public/description-helper.js";

const readDefault = name => JSON.parse(readFileSync(new URL("../public/data/" + name + ".json", import.meta.url), "utf8"));
const digits = code => String(code || "").replace(/\D/g, "");
const unique = values => [...new Set(values)].sort();
const validDate = value => Boolean(value) && Number.isFinite(Date.parse(value));

// Compare independent entries on a successor number, never copy the former rate.
function checkTransfers(check, evidence) {
  let total = 0, aligned = 0;
  for (const item of check.review) {
    if (!item.transfer) continue;
    const prior = unique(evidence(item.code));
    item.successors = item.transfer.current.map(code=>{
      const current = unique(evidence(code));
      const missing = prior.filter(id=>!current.includes(id));
      const complete = Boolean(prior.length && !missing.length);
      total++;
      if (complete) aligned++;
      return {code,current,missing,complete};
    });
    item.independent = item.successors.every(s=>s.complete);
  }
  check.independent = check.review.filter(r=>r.independent).length;
  check.summary += " · 后续号逐项核对 "+aligned+"/"+total+" 条覆盖旧号标记（含重复换号路径）";
}

// Compare only at current ten-digit granularity. Coverage does not resolve conditions.
function compareArchive(raw, official, local, current) {
  const compare = (prefix, table) => {
    const matching = current.filter(code=>code.startsWith(prefix));
    const matched = matching.filter(code=>table.some(key=>code.startsWith(key)));
    const conditional = matched.filter(code=>Object.keys(official).some(key=>code.startsWith(key) && official[key].condition));
    return {prefix,total:matching.length,matched:matched.length,conditional:conditional.length};
  };
  return [...raw.removed.map(k=>({...compare(k,Object.keys(official)),side:"本地"})),
    ...raw.added.map(k=>({...compare(k,local),side:"附件"}))];
}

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
  checks.section122.comparison = compareArchive(annex.comparison,annex.rows,
    read("section122-exclusions").codes,[...prefixes].filter(k=>k.length===10));
  const metals = read("section232"), vehicles = read("section232-vehicle-parts").lists;
  const metalGaps = absent(metals.entries.map(r => r.hts));
  const carGaps = absent(vehicles.flatMap(v => v.codes.map(r => r.hts)));
  record("section232", "主表旧号 " + metalGaps.length + " 个 · 车辆表旧号 " + carGaps.length + " 个编码",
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
  checks.adcvdOfficial.withoutHts = noHts.map(r => {
    const source = noticeFor(r);
    if (!source) return {id:r.case,product:r.product,pendingUrl:r.notice,disposition:dispositionFor(r),retained:Boolean(r.retained)};
    const codes = source.codes.filter(h=>prefixes.has(h));
    const unresolved = [...source.unresolved,...source.codes.filter(h=>!prefixes.has(h))];
    return {id:r.case,product:r.product,notice:{...source,codes,unresolved},retained:Boolean(r.retained)};
  });
  const supplement = checks.adcvdOfficial.withoutHts.filter(r=>r.notice);
  checks.adcvdOfficial.summary += " · 另核对公报 "+supplement.length+" 案，现行税号关联 "+
    supplement.reduce((n,r)=>n+r.notice.codes.length,0)+" 条，存疑或失配 "+
    supplement.reduce((n,r)=>n+r.notice.unresolved.length,0)+" 条";
  const archived = checks.adcvdOfficial.withoutHts.filter(r=>r.disposition).length;
  checks.adcvdOfficial.summary += " · 另有历史案件 " + archived + " 个 · 未核公报 " +
    (noHts.length - supplement.length - archived) + " 个";
  const scopeRows = scopeAudit(ita.cases, prefixes);
  const official = checks.adcvdOfficial;
  official.scopeRows = scopeRows;
  const deposits = depositAudit({...ita,cbpStatus:read("cbp-status")},latestReference,now);
  official.deposits = deposits;
  official.summary += " · 保证金表可查 " + deposits.available + " 案，列名企业或产销组合 " + deposits.named + " 条";
  if (deposits.cbp.alerts.length) official.warning += " · CBP 核查预警 " + deposits.cbp.alerts.length + " 案";
  if (deposits.stopped.length) official.summary += " · " + deposits.stopped.length + " 案停止暂停清算";
  if (deposits.paused.length) official.warning += " · " + deposits.paused.length + " 案保证金表暂停引用";
  official.summary += " · 已核书面范围关联 " + scopeRows.filter(x=>x.type==="scope").length +
    " 条 · 排除条款提示 " + scopeRows.filter(x=>x.type==="exclusion").length + " 条";
  if (ita.discoveryError) official.warning += " · 联邦公报发现新案失败，沿用已有案号";
  if (scopeRows.some(r=>r.type==="review")) official.warning += " · 书面范围变化待复核";
  const skipped = ita.cases.filter(r=>r.unparsed).map(r=>({
    id:r.case,count:r.unparsed,values:unique(r.unparsedNumbers || [])
  }));
  checks.adcvdOfficial.skipped = skipped;
  const subheadings = ita.cases.flatMap(r=>r.prefixes || []);
  const matchedPrefixes = subheadings.filter(code=>prefixes.has(code)).length;
  checks.adcvdOfficial.summary += " · 八位子目关联可查 "+matchedPrefixes+"/"+subheadings.length+
    " 条 · 另有 "+skipped.reduce((n,r)=>n+r.count,0)+" 项位数或格式待核";
  const aliases = unique(ad.entries.filter(r => !prefixes.has(r.htsDigits) && r.htsAliases?.some(a => prefixes.has(a))).map(r=>r.htsDigits));
  record("adcvdLocal", "按原始编码及前缀核对 · 其中 " + aliases.length + " 项另有可查别名",
    ad.entries.filter(r => !r.caseNumbers?.length || !r.htsDigits), absent(ad.entries.map(r => r.htsDigits)));
  for (const id of Object.keys(flagGroups)) {
    const data = read(id==="epaFlags" ? "epa-flags" : "fda-flags");
    const {lists,issues} = flagAudit(id,data,prefixes,now);
    const total = key=>lists.reduce((n,item)=>n+item[key],0);
    const summary = "CustomsInfo 共 " + data.count + " 条 · 现行十位号 " + total("exact") +
      " · 八位提示 " + total("broad") + " · 未在现行 HTS 列出 " + total("missing");
    record(id,summary,issues,absent(Object.keys(data.codes)),"第三方税号清单，需按实际商品复核");
    checks[id].flagLists = lists;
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
      transfer: (id==="adcvdLocal" ? caseTransfers : transfers).find(t => t.previous === code && t.current.every(h => prefixes.has(h))),
      code, siblings: code.length === 10 ? [...(children.get(code.slice(0,8)) || [])] : [],
      ...(id === "adcvdLocal" ? {cases: unique(ad.entries.filter(e=>e.htsDigits===code).flatMap(e=>e.caseNumbers))} : {})
    }));
  }
  const readFlags = read("fda-flags").codes;
  checkTransfers(checks.fdaFlags,code=>(readFlags[code] || []).map(item=>item.flag));
  checkTransfers(checks.section232,code=>[
    ...metals.entries.filter(e=>code.startsWith(e.hts)).map(e=>e.chapter99),
    ...vehicles.filter(v=>v.codes.some(x=>code.startsWith(x.hts))).map(v=>v.chapter99+" / "+v.zeroDutyChapter99)
  ]);
  // Link current ITA numbers to their original case for review only.
  const listed = new Map(ita.cases.map(r => [r.case,r]));
  for (const item of checks.adcvdLocal.review) {
    const links = ad.entries.filter(e=>e.htsDigits===item.code);
    item.aliases = unique(links.flatMap(e=>e.htsAliases||[]).filter(c=>prefixes.has(c)));
    item.currentByCase = item.cases.flatMap(id=>{
      const entry = listed.get(id);
      if (!entry) return [];
      const active = entry.codes.filter(code=>prefixes.has(code));
      const sameParent = active.filter(code=>item.code.length >= 8 && code.startsWith(item.code.slice(0,8)));
      const subheadings = unique((entry.prefixes || []).filter(c=>prefixes.has(c)));
      return [{id,activeCount:active.length, sameParent, subheadings, retained:Boolean(entry.retained)}];
    });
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
  for (const r of checks.adcvdLocal.review) {
    r.category = r.aliases.length ? "已有别名" : r.transfer ? "有换号表" :
      r.currentByCase.some(x=>x.sameParent.length) ? "同案同八位" :
      r.related?.length ? "同案同六位" :
      r.currentByCase.some(x=>x.activeCount) ? "仅同案有现行号" :
      r.currentByCase.some(x=>x.subheadings.length) ? "仅同案八位线索" : "缺直接线索";
  }
  const sorted = ["缺直接线索","仅同案八位线索","仅同案有现行号","同案同六位","同案同八位","有换号表","已有别名"];
  checks.adcvdLocal.review.sort((a,b)=>sorted.indexOf(a.category)-sorted.indexOf(b.category));
  checks.adcvdLocal.categories = sorted.map(label=>({label,count:checks.adcvdLocal.review.filter(r=>r.category===label).length}));
  reviewLegacyCodes(checks.adcvdLocal,ita,prefixes,ad.entries);
  const history = checks.adcvdLocal;
  const linkedHistory = history.review.filter(row=>row.transfer);
  history.routes = {
    total:linkedHistory.length,
    partial:linkedHistory.filter(row=>!row.independent && row.successors.some(s=>s.current.length)).length,
    missing:linkedHistory.filter(row=>!row.independent && !row.successors.some(s=>s.current.length)).length,
    unresolved:history.review.length-linkedHistory.length
  };
  const legacy = checks.fdaFlags.review.find(r => r.code === "1901108500");
  if (legacy?.transfer) {
    legacy.archive = "https://www.usitc.gov/publications/tariff_affairs/pub4653.pdf#page=33";
    legacy.note = "USITC 2017 对照表列出新旧号关系。仅按后续号本身的记录提示 FDA 标记。";
  }
  checks.policyRules.notices = policy.alerts.filter(a => a.severity === "info").map(a=>({
    title:a.message,url:a.sourceUrl,date:a.publicationDate,
    review:/^https:\/\/www\.federalregister\.gov\/documents\/2026\/12\/16\/2026-25558\//.test(a.sourceUrl)
      ? "已核对墨西哥产能过剩调查决定。该公告未列本项目对华计税变更，后续行动另行跟进。" : undefined
  }));
  if (checks.policyRules.notices.length && checks.policyRules.notices.every(n=>n.review) &&
      policy.alerts.length === checks.policyRules.notices.length && checks.policyRules.warning==="有候选公告待复核")
    checks.policyRules.warning = "";
  for (const id of ["section232","adcvdLocal","fdaFlags","epaFlags"]) {
    const a = checks[id], n = a.review.filter(r => r.transfer).length;
    if (n) a.summary += (id==="adcvdLocal" ? " · 有换号路径 " : " · 已查明换号 ") + n + " 项" + (a.independent != null
      ? "，其中 " + a.independent + " 项的后续号均有独立记录" : "，适用范围待核");
  }
  return checks;
}
