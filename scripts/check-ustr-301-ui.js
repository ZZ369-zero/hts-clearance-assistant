import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { reviewedOriginEdition } from "../public/origin-estimate.js";
import { flagReviewIssue } from "../public/flag-evidence.js";
import { replayFiles } from "./monitor-snapshot.js";
import { easternDay, mpfSchedule, formalMpfAmount } from "../public/fee-schedule.js";
import { matchCertificationRules } from "../public/certification-rule-engine.js";
import { combinedRate, pieceRule, productTitle, updateViewed } from "../public/product-view.js";
import { sourceHealth } from "../public/source-health.js";

// Execute the actual page code and its imports against committed static snapshots.
// Only browser DOM primitives, fetch, and the clock are replaced; rule building,
// static API lookup, rendering, and calculator logic remain the production code.
const appUrl = new URL("../public/app.js", import.meta.url);
const importModules = [];
const requestedChapters = new Set();
let appSource = readFileSync(appUrl, "utf8");
for (const match of appSource.matchAll(/^import\s+([\s\S]*?)\s+from\s+"([^"]+)";/gm)) {
  const index = importModules.length;
  importModules.push(await import(new URL(match[2], appUrl)));
  appSource = appSource.replace(match[0], `const ${match[1]} = __imports[${index}];`);
}
assert.match(appSource, /^init\(\);\r?$/m, "page bootstrap must be recognized");
appSource = appSource.replace(/^init\(\);\r?$/m, "");
appSource += `\n;globalThis.page = { state, els, api, changeOrigin, annualPreview, renderOriginEstimate, renderAuditDetails, loadPolicyRules, loadForcedLaborExemptions, loadEpaFlags, loadFdaFlags,
  loadUstrExclusionRows, loadAdditionalDuties, renderAdditionalCodes, renderDetail, applyRate,
  search, loadCasePanel, renderCasePanel, refreshEstimateDay, loadDescriptionTranslations, loadStaticData, calculate, updateMpf, showSearchPrompt, loadSyncStatus, staticRuntime, handleUstrProductConditionChange };`;

function element() {
  const classes = new Set();
  return {
    value: "0", checked: false, textContent: "", innerHTML: "", dataset: {},
    classList: {
      add: (...values) => values.forEach((value) => classes.add(value)),
      remove: (...values) => values.forEach((value) => classes.delete(value)),
      toggle(value, enabled = !classes.has(value)) {
        if (enabled) classes.add(value); else classes.delete(value);
        return enabled;
      }
    },
    setAttribute() {}, addEventListener() {}, querySelectorAll: () => []
  };
}

async function openPage({ date = "2026-11-20T12:00:00.000Z", origin = "China", missingHeading = false } = {}) {
  const nodes = new Map();
  const location = new URL("https://example.github.io/hts-clearance-assistant/?static=1");
  const fixture = { missingHeading };
  const fetches = [];
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [date])); }
    static now() { return Date.parse(date); }
  }
  const context = vm.createContext({
    __imports: importModules, Date: Clock, URL, URLSearchParams, console, setTimeout,
    window: { location },
    document: {
      baseURI: location.href, body: element(),
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, element());
        return nodes.get(selector);
      },
      querySelectorAll: () => []
    },
    async fetch(url, options = {}) {
      const file = new URL(url).pathname.split("/data/")[1];
      assert.ok(file && !file.includes(".."), `unexpected fetch: ${url}`);
      if (file.startsWith("chapters/")) requestedChapters.add(file.replace(/\.json$/, ""));
      fetches.push({ file, cache: options.cache });
      if (fixture.networkError) {
        fixture.networkError=false;
        throw new TypeError("connection lost");
      }
      if (fixture.unavailable?.includes(file)) return {ok:false,status:404};
      if (fixture.httpError) return {ok:false,status:fixture.httpError};
      const snapshot = JSON.parse(readFileSync(new URL(`../public/data/${file}`, import.meta.url), "utf8"));
      if (file==="source-review.json") fixture.editReview?.(snapshot);
      if (file==="chapter99.json" && fixture.duplicate) snapshot.value.push(snapshot.value.find(r=>r.htsno===fixture.duplicate));
      if (file==="cbp-status.json" && fixture.cbpIssue) {
        if (fixture.cbpIssue==="offline") return {ok:false,status:503};
        Object.assign(snapshot.cases["C-570-915"],{status:fixture.cbpIssue,related:"1234567"});
      }
      if (fixture.hideCode && file.startsWith("chapters/")) {
        snapshot.value = snapshot.value.filter(r=>r.htsno?.replaceAll(".","")!==fixture.hideCode);
      }
      if (file === "chapter99.json" && fixture.missingHeading) {
        snapshot.value = snapshot.value.filter((row) => row.htsno !== "9903.88.69");
      }
      return { ok: true, json: async () => snapshot };
    }
  });
  vm.runInContext(appSource, context, { filename: "public/app.js" });
  const page = context.page;
  await page.loadPolicyRules();
  page.state.policyRules.defaultOriginCountry = origin;
  await page.loadForcedLaborExemptions();
  await page.loadUstrExclusionRows();
  page.els.customsValue.value = "10000";
  return { page, fixture, fetches, setDate(value) { date = value; } };
}

async function selectHts(page, hts) {
  const response = await page.api(`/api/search?q=${hts}`);
  const row = response.value.find((candidate) => candidate.htsno.replace(/\D/g, "") === hts);
  assert.ok(row, `static search must resolve ${hts}`);
  page.state.selected = row;
  page.renderDetail(row);
  page.applyRate(row);
  await page.loadAdditionalDuties(row);
  assert.doesNotMatch(page.els.additionalDutyList.innerHTML, /读取失败/, "page must render successful duty lookup");
  return row;
}

function assertExcluded(page, row) {
  assert.equal(page.els.surchargeRate.textContent, "12.5%", "surcharge card must omit excluded 25%");
  assert.equal(page.els.additionalRate.value, "12.5", "calculator input must agree with surcharge card");
  assert.equal(page.els.generalRate.value, "3", "ordinary rate is not excluded");
  assert.equal(page.els.miniGeneralRate.textContent, "3%", "ordinary rate card is unchanged");
  assert.equal(page.els.baseDuty.textContent, "$300.00");
  assert.equal(page.els.extraDuty.textContent, "$1,250.00");
  assert.equal(page.els.totalDuty.textContent, "$1,550.00");
  assert.ok(!page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03"));
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.05.31" && item.rate === 12.5));
  assert.match(page.els.surchargeBreakdown.textContent, /9903\.88\.03.*9903\.88\.69.*不计入/);
  assert.match(page.els.additionalDutyList.innerHTML, /not-applied excluded/);
  assert.match(page.els.restrictionList.innerHTML, /not-applied excluded/);
  assert.match(page.els.additionalDutyList.innerHTML, /25%/);
  assert.match(page.els.additionalDutyList.innerHTML, /2027-01-09/);
  assert.match(page.renderAdditionalCodes(row), /25% 已排除 · 不计入/);
  assert.doesNotMatch(page.els.additionalDutySplit.innerHTML, /9903\.88\.03|99038803/);
  assert.doesNotMatch(page.els.taxBreakdown.innerHTML, /37\.5%/);
}

function assertSprayerExcluded(page, row) {
  assert.equal(page.els.surchargeRate.textContent, "25%", "301 exclusion leaves only aluminum 232 in the surcharge card");
  assert.equal(page.els.additionalRate.value, "25", "calculator input must use the effective 25%, not the pre-exclusion 50%");
  assert.equal(page.els.generalRate.value, "0", "ordinary Free rate stays zero");
  assert.equal(page.els.miniGeneralRate.textContent, "Free", "ordinary rate card stays Free");
  assert.equal(page.els.baseDuty.textContent, "$0.00");
  assert.equal(page.els.extraDuty.textContent, "$2,500.00");
  assert.equal(page.els.totalDuty.textContent, "$2,500.00");
  assert.ok(!page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03"), "excluded 301 must not enter the calculator breakdown");
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.82.09" && item.rate === 25), "aluminum 232 remains in the calculator breakdown");
  assert.ok(!page.state.additionalDutyBreakdown.some((item) => item.code === "9903.05.31"), "the independent 232 overlap continues to use the forced-labor exclusion path");
  assert.match(page.els.surchargeBreakdown.textContent, /232-Aluminum 25%/);
  assert.match(page.els.surchargeBreakdown.textContent, /9903\.88\.03.*9903\.88\.69.*不计入/);
  assert.match(page.els.additionalDutyList.innerHTML, /not-applied excluded/);
  assert.match(page.els.additionalDutyList.innerHTML, /9903\.82\.09/);
  assert.match(page.els.additionalDutyList.innerHTML, /2027-01-09/);
  assert.match(page.renderAdditionalCodes(row), /301 9903\.88\.03 25% 已排除 · 不计入/);
  assert.match(page.els.additionalDutySplit.innerHTML, /9903(?:\.82\.09|8209)/);
  assert.doesNotMatch(page.els.additionalDutySplit.innerHTML, /9903\.88\.03|99038803/);
  assert.match(page.els.taxBreakdown.innerHTML, /9903(?:\.82\.09|8209)/);
  assert.doesNotMatch(page.els.taxBreakdown.innerHTML, /50%/);
}

function assertSprayerNotExcluded(page, row, label) {
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03" && item.rate === 25), label);
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.82.09" && item.rate === 25), `${label}: aluminum 232 remains applied`);
  assert.equal(page.els.surchargeRate.textContent, "50%", `${label}: both 301 and aluminum 232 remain in the subtotal`);
  assert.equal(page.els.additionalRate.value, "50", `${label}: calculator agrees with the non-excluded subtotal`);
  assert.doesNotMatch(page.renderAdditionalCodes(row), /9903\.88\.03 25% 已排除/, label);
  assert.doesNotMatch(page.els.surchargeBreakdown.textContent, /9903\.88\.03 已由 9903\.88\.69 排除/, label);
}

const previous = mpfSchedule(easternDay(new Date("2026-10-01T03:59:59Z")));
const latest = mpfSchedule(easternDay(new Date("2026-10-01T04:00:00Z")));
assert.equal(previous.min, 33.58);
assert.equal(previous.max, 651.50);
assert.equal(latest.fiscalYear, 2027);
assert.equal(mpfSchedule("2027-09-30"), latest);
for (const date of ["2027-10-01", "2026-02-30", "2025-09-30", ""]) assert.equal(mpfSchedule(date), null);
for (const [amount, expected] of [[0, 0], [5000, 34.58], [10000, 34.64], [300000, 670.86]]) {
  assert.equal(formalMpfAmount(amount, latest), expected);
}
const { page: feesPage } = await openPage();
const feeEls = feesPage.els;
feeEls.mpfDate.value = "2026-10-01";
feeEls.mpfEnabled.checked = true;
feeEls.hmfEnabled.checked = true;
feeEls.hmfRate.value = "0.125";
feesPage.updateMpf();
assert.equal(feeEls.fees.textContent, "$47.14");
assert.match(feeEls.feeReference.innerHTML, /FY2027.*34\.58.*670\.86/);
feeEls.customsValue.value = "5000";
feeEls.hmfEnabled.checked = false;
feesPage.calculate();
assert.equal(feeEls.totalDuty.textContent, "$34.58");
feeEls.mpfDate.value = "2027-10-01";
feesPage.updateMpf();
assert.equal(feeEls.totalDuty.textContent, "—");
feeEls.manualMpf.checked = true;
feeEls.mpfMin.value = "25";
feeEls.mpfMax.value = "21";
feeEls.mpfRate.value = "0.5";
feesPage.updateMpf();
assert.equal(feeEls.totalDuty.textContent, "—");
feeEls.mpfMax.value = "50";
feesPage.calculate();
assert.equal(feeEls.totalDuty.textContent, "$25.00");
feeEls.customsValue.value = "";
feesPage.calculate();
assert.equal(feeEls.totalDuty.textContent, "—");
feesPage.showSearchPrompt();
assert.equal(feesPage.state.selected, null);
const health = (id, detail, nextSyncAt) => sourceHealth({id, state:{status:"ok", detail, nextSyncAt}}, Date.parse("2026-12-28"));
assert.equal(health("section232", { retainedPreviousRows: true }).status, "warning");
assert.equal(health("adcvdLocal", { updatedAt:"2026-07-06T00:00:00Z" }).version, "2026-07-06");
assert.equal(health("htsStatus", {}, "2026-12-27").status, "warning");
assert.equal(health("htsStatus", {}, "2026-12-29").status, "ok");
assert.equal(health("section122", {}).status, "warning");
await feesPage.loadSyncStatus();
assert.match(feeEls.syncAutoStatus.textContent,/HTS|税表/);
assert.match(feeEls.syncSourceList.innerHTML,/上次全量获取/);
assert.match(feeEls.syncSourceList.innerHTML, /未全量同步官方案件/);
assert.doesNotMatch(feeEls.syncSourceList.innerHTML, /data-sync-source=/);
console.log("Fee and source tests passed: class 499, fiscal year, minimum, maximum, empty inputs, overrides, retained and overdue data.");

assert.match(feeEls.reviewStatus.innerHTML, /官方来源核对与变更提醒/);
assert.match(feeEls.reviewStatus.innerHTML, /CustomsInfo/);
assert.match(feeEls.reviewStatus.innerHTML, /白宫 Annex II/);
assert.match(feeEls.reviewStatus.innerHTML, /对华排除延期跟踪/);
const sourceReview=JSON.parse(readFileSync(new URL("../public/data/source-review.json",import.meta.url),"utf8"));
const flagTime = sourceReview.checks.fdaFlags.checkedAt;
const { page: flagPage, fixture:flagFixture, setDate:setFlagDate } = await openPage({date:flagTime});
await Promise.all([flagPage.loadSyncStatus(),flagPage.loadEpaFlags(),flagPage.loadFdaFlags()]);
assert.match(flagPage.els.syncSourceList.innerHTML,/源表版本与现行 HTS 核对/);
assert.match(flagPage.els.reviewStatus.innerHTML,/CBP 公告核查记录/);
for (const code of ["8428330000","8509805095","8443310000","3001900150"]) {
  const response = await flagPage.api("/api/search?q="+code);
  const item = response.value.find(r=>r.htsno.replaceAll(".","")===code);
  flagPage.renderDetail(item);
  const html = flagPage.els.certificationList.innerHTML;
  assert.match(html,/CustomsInfo 税号表 XLS/);
  if(code==="3001900150" && flagPage.state.fdaReview) assert.match(html,/CBP 68290408/);
  else assert.match(html,/申报前核对 ACE/);
}
// Replay the snapshot at review time, then force expiry and a network failure.
const verified = sourceReview.checks.fdaFlags;
const fdaSource = flagPage.state.syncSources.find(s=>s.id==="fdaFlags");
if (fdaSource?.state?.status==="ok" && !fdaSource.state.detail.retainedPreviousRows &&
    !flagReviewIssue("fdaFlags",verified,flagPage.state.fdaFlags,Date.parse(flagTime))) {
  assert.ok(flagPage.state.fdaReview);
  assert.match(flagPage.els.reviewStatus.innerHTML,/FD1 · 一致/);
  const response = await flagPage.api("/api/search?q=0301110090");
  const row = response.value.find(r=>r.htsno.replaceAll(".","")==="0301110090");
  flagPage.state.selected = row;
  flagPage.renderDetail(row);
  const shown = ()=>flagPage.els.certificationList.innerHTML;
  assert.match(shown(),/CBP 65047297/);
  flagPage.els.customsValue.value="912.34";
  setFlagDate(new Date(Date.parse(flagTime)+14*3600000).toISOString());
  await flagPage.loadSyncStatus(true);
  assert.doesNotMatch(shown(),/CBP 65047297/);
  assert.doesNotMatch(flagPage.els.reviewStatus.innerHTML,/FD1 · 一致/);
  assert.match(flagPage.els.reviewStatus.innerHTML,/官方核查待更新/);
  setFlagDate(flagTime);
  await flagPage.loadSyncStatus(true);
  assert.match(shown(),/CBP 65047297/);
  const originalRows = flagPage.state.fdaFlags.codes["0301110090"];
  flagPage.state.fdaFlags.codes["0301110090"]=[{flag:"FD3"}];
  await flagPage.loadSyncStatus(true);
  assert.match(flagPage.els.reviewStatus.innerHTML,/公告标记待核 · 0301110090 \/ FD1/);
  assert.doesNotMatch(shown(),/CBP 65047297/);
  flagPage.state.fdaFlags.codes["0301110090"]=originalRows;
  await flagPage.loadSyncStatus(true);
  assert.match(shown(),/CBP 65047297/);
  flagFixture.unavailable=["source-review.json"];
  await flagPage.loadSyncStatus(true);
  assert.doesNotMatch(shown(),/CBP 65047297/);
  assert.equal(flagPage.els.customsValue.value,"912.34");
}
const { page: itaPage } = await openPage({date:sourceReview.checks.section232.checkedAt});
await itaPage.loadSyncStatus();
const cards = itaPage.els.syncSourceList.innerHTML;
const originalCards = itaPage.els.syncSourceList.innerHTML;
itaPage.els.syncSourceList.innerHTML = "expanded";
await itaPage.loadSyncStatus(true);
assert.equal(itaPage.els.syncSourceList.innerHTML,"expanded","Unchanged polling must preserve expanded lists");
itaPage.els.syncSourceList.innerHTML = originalCards;
const official = itaPage.state.syncSources.find(s=>s.id==="adcvdOfficial").audit;
if (official.withoutHts?.some(r=>r.id==="A-570-232" && r.notice?.codes.includes("8414801615"))) {
  assert.match(cards,/2026-24455/);
  await selectHts(itaPage, "8414801615");
  assert.match(itaPage.els.adMatches.innerHTML,/A-570-232/);
  assert.match(itaPage.els.adMatches.innerHTML,/2026-24455/);
  assert.match(itaPage.els.adMatches.innerHTML,/初裁公告/);
  assert.equal(itaPage.els.adCvdRate.value, "0");
}
const legacyAudit = itaPage.state.syncSources.find(s=>s.id==="adcvdLocal").audit;
if (legacyAudit.routes) {
  assert.match(cards,/部分同案记录待核/);
  assert.match(cards,/尚无完整换号路径/);
  assert.match(cards,/2022 基础版 CSV/);
  const history=itaPage.renderAuditDetails(legacyAudit);
  for (const r of legacyAudit.review)
    assert.equal(history.split("<b>"+r.code+"</b> · ").length-1,1,r.code);
}
for (const code of ["3907690010","3907690050"]) {
  await selectHts(itaPage,code);
  const html=itaPage.els.adMatches.innerHTML;
  assert.match(html,/A-570-024/);
  assert.match(html,/C-570-025/);
  if (!html.includes("原文待核")) {
    assert.match(html,/3907\.69\.0050.*脚注 18.*3907\.69\.0010/);
    assert.match(html,/2022-07863\.htm/);
    assert.match(html,/2022-07721\.htm/);
    // Help buttons repeat the full explanation in title and aria-label.
    const visible=html.replace(/<[^>]+>/g,"");
    assert.equal(visible.split("脚注 18").length-1,1);
    assert.match(html,/本案保证金另核/);
  }
  assert.doesNotMatch(html,/本地整理表 · 十位税号/);
  assert.equal(itaPage.els.adCvdRate.value,"0");
}
{
  const clock = await openPage({date:"2027-01-01T04:59:59Z"});
  assert.equal(clock.page.annualPreview("2027HTSBasic"),true);
  assert.equal(clock.page.annualPreview("2026HTSRev24"),false);
  clock.setDate("2027-01-01T05:00:00Z");
  assert.equal(clock.page.annualPreview("2027HTSBasic"),false);
}
const audit232 = itaPage.state.syncSources.find(s=>s.id==="section232").audit;
if (audit232.pending232?.length) {
  assert.match(cards,/按现行税号查看清单差异/);
  assert.equal(new Set(audit232.pending232.map(row=>row.code)).size,audit232.pending232.length);
}
const transfer = audit232.review?.find(r=>r.code==="8413919010");
if (transfer?.successors?.some(t=>t.code==="8413919015" && !t.complete)) {
  await selectHts(itaPage, "8413919015");
  assert.match(itaPage.els.adMatches.innerHTML,/8413919010/);
  assert.match(itaPage.els.riskSummary.innerHTML,/旧税号关联待核/);
  assert.doesNotMatch(itaPage.els.additionalDutyList.innerHTML,/未命中.{0,50}不适用/s);
}
if (audit232.noteTables?.byCode["8479909510"]?.some(r=>r.note==="16(c)(x)") &&
    audit232.review?.some(r=>r.code==="8479909596" && r.successors?.some(s=>s.code==="8479909510" && !s.complete))) {
  await selectHts(itaPage, "8479909510");
  const text = itaPage.els.adMatches.innerHTML;
  assert.match(itaPage.els.surchargeBreakdown.textContent,/232 换号待核/);
  assert.match(text,/钢衍生品 8479\.90\.95/);
  if (reviewedOriginEdition(audit232.noteTables.release)) assert.match(text,/正好 15% 不适用该项/);
  assert.match(text,/hts\.usitc\.gov\/reststop\/file\?release=\d{4}HTS(?:Basic|Rev\d+)&amp;filename=Chapter%2099#page=\d+/);
  assert.match(cards,/钢衍生品 8479\.90\.95/);
  const currentList=cards.split("按现行税号查看清单差异")[1].split("</details>")[0];
  assert.match(currentList,/换号表第 61 页/);
  assert.match(currentList,/仅上级税目列名.*钢衍生品 8479\.90\.95/s);
  assert.match(currentList,/Chapter%2099#page=\d+/);
  const subtotal = itaPage.els.surchargeRate.textContent;
  const original = audit232.noteTables;
  audit232.noteTables = null;
  await selectHts(itaPage, "8479909510");
  assert.doesNotMatch(itaPage.els.adMatches.innerHTML,/钢衍生品 8479\.90\.95/);
  assert.equal(itaPage.els.surchargeRate.textContent,subtotal);
  assert.match(itaPage.els.surchargeBreakdown.textContent,/第 99 章比对暂不可用/);
  audit232.noteTables = original;
}
if (audit232.noteTables?.groups===13 && audit232.pending232?.some(row=>row.level==="unlisted")) {
  assert.match(cards,/所核 13 组清单未列/);
  for (const [current, count, pattern] of [
    ["8413919044",2,/材质证明/],["8708295150",1,/适配车型/],
    ["7616995155",1,/第 76 章不适用/],["8536908540",1,/材质证明/]
  ]) {
    const row = audit232.pending232.find(r=>r.code===current);
    if (!row || !row.missing.length || !reviewedOriginEdition(audit232.noteTables.release)) continue;
    await selectHts(itaPage,current);
    const html=itaPage.els.adMatches.innerHTML;
    assert.equal(row.previous.length,count);
    assert.equal((html.match(/class="estimate-notice transfer-232"/g)||[]).length,1);
    for (const old of row.previous) assert.ok(html.includes(old));
    assert.match(html,pattern);
    if (row.level==="unlisted") {
      assert.match(itaPage.els.surchargeBreakdown.textContent,/不能据此认定豁免/);
      assert.ok(!itaPage.state.additionalDutyBreakdown.some(item=>/^9903\.82\./.test(item.code)));
    }
  }
}
await selectHts(itaPage, "4412100500");
assert.match(itaPage.els.adMatches.innerHTML, /adcvdcase=A-570-211/);
assert.match(itaPage.els.adMatches.innerHTML, /adcvdcase=C-570-212/);
assert.equal(itaPage.els.adCvdRate.value, "0");
if (official.withoutHts.some(r=>r.id==="C-570-233" && r.notice?.codes.includes("8414801615"))) {
  await selectHts(itaPage,"8414801615");
  assert.match(itaPage.els.adMatches.innerHTML,/C-570-233/);
  assert.match(itaPage.els.adMatches.innerHTML,/2026-20165/);
  assert.equal(itaPage.els.adCvdRate.value,"0");
}
for (const row of (official.scopeRows || []).filter(x=>x.type==="exclusion")) {
  const hit = (await itaPage.api("/api/adcvd?hts="+row.code)).value.filter(x=>x.caseNumbers.includes(row.id));
  assert.equal(hit.length,1);
  assert.equal(hit[0].evidence,"exclusion");
}
const broad = await itaPage.api("/api/adcvd?hts=44121005");
assert.ok(!broad.value.some(row => row.itaCheckedAt), "don't widen ten-digit ITA matches");
console.log("Official review, AD/CVD matching and manual-only rate tests passed.");

const {page:splitPage} = await openPage({date:"2026-07-01T04:00:00Z"});
for (const digits of ["3926909915","3926909920"]) {
  const row = await selectHts(splitPage,digits);
  assert.match(splitPage.renderAdditionalCodes(row),/9903\.88\.15 7\.5% 已排除/);
  assert.match(splitPage.els.restrictionList.innerHTML,/20\(vvv\)\(iv\)\(4\)/);
  assert.match(splitPage.els.restrictionList.innerHTML,/2026-07-01/);
  assert.doesNotMatch(splitPage.els.restrictionList.innerHTML,/9903\.88\.15 的 25%|无豁免/);
  assert.ok(!splitPage.state.additionalDutyBreakdown.some(r=>r.code==="9903.88.15"));
}
const {page:preSplit} = await openPage({date:"2026-07-01T03:59:59Z"});
await selectHts(preSplit,"3926909915");
assert.ok(preSplit.state.additionalDutyBreakdown.some(r=>r.code==="9903.88.15" && r.rate===7.5));
const {page:missingListing} = await openPage({missingHeading:true});
await selectHts(missingListing,"3926909920");
assert.ok(missingListing.state.additionalDutyBreakdown.some(r=>r.code==="9903.88.15" && r.rate===7.5));

const {page:labels} = await openPage();
await labels.loadDescriptionTranslations();
for (const [code,label,count] of [
  ["8421390115","除尘及空气净化设备 › 其他","5/5"],
  ["3923210095","袋及包（包括锥形袋） › 乙烯聚合物制 › 其他","5/5"],
  ["3921190090","其他塑料板、片、膜、箔及扁条 › 蜂窝状 › 其他塑料制 › 其他","4/4"],
  ["8424909080","品目 8424 › 零件 › 其他","4/4"]
]) {
  await labels.search(code);
  assert.equal(labels.els.railProduct.textContent,label);
  assert.ok(labels.els.resultsBody.innerHTML.includes(label));
  assert.equal(labels.els.productEnglish.textContent,"Other");
  assert.equal(labels.els.pathCoverage.textContent,"中文 "+count+" 级");
  assert.equal(labels.els.classificationPath.open,false);
}
assert.match(labels.els.pathPreview.textContent,/灭火器/);
assert.match(labels.els.classificationPathList.innerHTML,/fire extinguishers/);
const genericTitle = productTitle([
  {htsno:"0000",description:"Untranslated parent:"},{description:"Other :"}, {description:"Other",zh:"其他"}
], r=>r.zh, r=>r.description);
assert.equal(genericTitle.title,"品目 0000 › 其他");
assert.equal(genericTitle.preview,"Untranslated parent:");
const { page: toolsPage } = await openPage();
await selectHts(toolsPage, "8201600000");
const tools = toolsPage.els;
assert.match(tools.railProduct.textContent, /^绿篱剪、双手修枝剪/);
assert.doesNotMatch(tools.railProduct.textContent, /Handtools/);
assert.match(tools.productEnglish.textContent, /^Hedge shears/);
assert.doesNotMatch(tools.classificationPathList.innerHTML, /Hedge shears, two-handed/);
assert.equal(tools.classificationPath.open, false);
assert.equal(tools.pathCoverage.textContent, "中文 2/2 级");
assert.equal(tools.pathPreview.textContent,"");
assert.match(tools.pathCrumbs.textContent, /82.*8201.*8201\.60/);
assert.equal(tools.miniGeneralRate.textContent, "2.8%");
assert.equal(tools.unitRate.textContent, "+ 1¢/件");
assert.equal(tools.combinedUnit.textContent, "+ 1¢/件");
assert.equal(tools.combinedRate.textContent, combinedRate("1¢ each + 2.8%", tools.surchargeRate.textContent));
assert.equal(tools.totalDuty.textContent, "—");
tools.pieceCount.value = "100";
toolsPage.calculate();
assert.equal(tools.baseDuty.textContent, "$281.00");
tools.pieceCount.value = "1.5";
toolsPage.calculate();
assert.equal(tools.totalDuty.textContent, "—");
assert.equal(pieceRule("1¢ each + 2.8% on the case"), null);
assert.equal(combinedRate("5¢/kg", "25%"), "待核算");
assert.equal(combinedRate("", "25%"), "待核算");
assert.equal(combinedRate("Free", "0%"), "0%");
assert.equal(updateViewed([{code:"1",time:1}],{code:"1",time:2}).length,1);
const fdaFlags = JSON.parse(readFileSync(new URL("../public/data/fda-flags.json", import.meta.url), "utf8"));
assert(!Object.keys(fdaFlags.codes).some(code => code.startsWith("00")));
const advisory = matchCertificationRules({htsno:"9801.00.11.00"}, {fdaFlags}).find(r=>r.id==="fda-flag-fd3");
assert.equal(advisory.status,"review");
assert.deepEqual(advisory.matchedPrefixes, ["98010011"]);
assert.deepEqual(advisory.matchedExactCodes, []);
assert.equal(sourceHealth({state:{status:"ok",detail:{count:0}}}).status, "error");
assert.equal(sourceHealth({audit:{through:"2026-07-24"},state:{status:"ok"}}, Date.parse("2026-07-25")).status, "expired");
assert.match(feeEls.syncSourceList.innerHTML,/查看待核编码/);
console.log("Product overview, per-piece duty, FDA scope and source warnings passed.");
const { page: canvasPage } = await openPage();
for (const code of ["3921190090", "3921190010"]) {
  await selectHts(canvasPage, code);
  const html = canvasPage.els.adMatches.innerHTML;
  assert.equal(html.match(/<b>A-570-899<\/b>/g)?.length, 1);
  assert.match(html, /艺术画布/);
  assert.match(html, /范围待核/);
  assert.match(html, /未自动计入反倾销税/);
  assert.match(html, /2022-22152\.htm/);
  assert.match(html, /查 CBP 指令/);
  assert.match(html, /https:\/\/beta\.trade\.gov\/adcvd\?adcvdcase=A-570-899/);
  assert.equal(canvasPage.els.adCvdRate.value, "0");
  const lookup = await canvasPage.api("/api/adcvd?hts=3921.19." + code.slice(6));
  const match = lookup.value.find(item => item.caseNumbers.includes("A-570-899"));
  assert.equal(match.matchedHtsDigits, code);
  assert.deepEqual([...match.orderTypes], ["AD"]);
}
for (const [code, count] of [["39211900", 1], ["5901902000", 1], ["3921190020", 0], ["3921130090", 0]]) {
  const lookup = await canvasPage.api("/api/adcvd?hts=" + code);
  assert.equal(lookup.value.filter(item => item.caseNumbers.includes("A-570-899")).length, count, code);
}
const originalAmount = canvasPage.els.totalDuty.textContent;
canvasPage.els.adCvdRate.value = "5";
canvasPage.calculate();
assert.equal(canvasPage.els.adCvdRate.value, "5");
assert.notEqual(canvasPage.els.totalDuty.textContent, originalAmount, "only manual AD input affects the estimate");
console.log("AD scope UI checks passed: canvas successors, neighbors, case link, manual rate.");

const current = await openPage();
const listedRow = await selectHts(current.page, "3923210095");
assertExcluded(current.page, listedRow);

const sprayerRow = await selectHts(current.page, "8424909080");
assertSprayerExcluded(current.page, sprayerRow);

const neighboringSprayerPart = await selectHts(current.page, "8424909020");
assert.ok(current.page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03" && item.rate === 25));
assert.doesNotMatch(current.page.renderAdditionalCodes(neighboringSprayerPart), /已排除/);
assert.doesNotMatch(current.page.els.surchargeBreakdown.textContent, /已由.*排除/);
assertSprayerExcluded(current.page, await selectHts(current.page, "8424909080"));

// Re-selecting a conditional product must clear the prior automatic exclusion;
// switching back must also restore the correct calculator amount.
const conditionalRow = await selectHts(current.page, "8516290090");
assert.ok(current.page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03" && item.rate === 25));
assert.doesNotMatch(current.page.renderAdditionalCodes(conditionalRow), /已排除/);
assert.match(current.page.els.additionalDutyList.innerHTML, /条件豁免|待核|需复核|有豁免/);
assertExcluded(current.page, await selectHts(current.page, "3923210095"));

const finalDay = await openPage({ date: "2027-01-10T04:59:59.999Z" });
assertExcluded(finalDay.page, await selectHts(finalDay.page, "3923210095"));
assertSprayerExcluded(finalDay.page, await selectHts(finalDay.page, "8424909080"));
for (const options of [
  { date: "2027-01-10T05:00:00.000Z" },
  { origin: "Canada" },
  { missingHeading: true }
]) {
  const { page } = await openPage(options);
  const row = await selectHts(page, "3923210095");
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.03" && item.rate === 25), JSON.stringify(options));
  assert.doesNotMatch(page.renderAdditionalCodes(row), /已排除/);
  assert.doesNotMatch(page.els.surchargeBreakdown.textContent, /已由.*排除/);
}

for (const options of [
  { date: "2027-01-10T05:00:00.000Z" },
  { origin: "Canada" },
  { missingHeading: true }
]) {
  const { page } = await openPage(options);
  const row = await selectHts(page, "8424909080");
  assertSprayerNotExcluded(page, row, `8424.90.9080 must not auto-exclude outside verified conditions: ${JSON.stringify(options)}`);
}

// A failed/missing heading must be recoverable through the real force-refresh
// cache path, including the search-list cache introduced for exclusion badges.
const refresh = await openPage({ missingHeading: true });
await selectHts(refresh.page, "3923210095");
refresh.fixture.missingHeading = false;
await refresh.page.loadUstrExclusionRows(true);
assert.ok(refresh.fetches.some((request) => request.file === "chapter99.json" && request.cache === "reload"));
assertExcluded(refresh.page, await selectHts(refresh.page, "3923210095"));
assertSprayerExcluded(refresh.page, await selectHts(refresh.page, "8424909080"));

async function confirmPurifier(page, checked) {
  const input = { checked, disabled: false, dataset: { ustrProductCondition: "airPurifierUnder36kg" } };
  await page.handleUstrProductConditionChange({ target: { closest: () => input } });
}

function assertPurifier(page, row, excluded) {
  assert.equal(page.els.generalRate.value, "0");
  assert.equal(page.els.miniGeneralRate.textContent, "Free");
  assert.equal(page.els.surchargeRate.textContent, excluded ? "12.5%" : "37.5%");
  assert.equal(page.els.additionalRate.value, excluded ? "12.5" : "37.5");
  assert.equal(page.els.totalDuty.textContent, excluded ? "$1,250.00" : "$3,750.00");
  assert.equal(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.88.01"), !excluded);
  assert.ok(page.state.additionalDutyBreakdown.some((item) => item.code === "9903.05.31" && item.rate === 12.5));
  assert.match(page.els.restrictionList.innerHTML, /电动空气净化设备/);
  assert.match(page.els.restrictionList.innerHTML, /低于 36 公斤（不含 36 公斤）/);
  assert.match(page.els.restrictionList.innerHTML, /data-ustr-product-condition="airPurifierUnder36kg"/);
  assert.match(page.els.restrictionList.innerHTML, /商品内部含芯片，不等于符合半导体排除/);
  assert.match(page.els.additionalDutyList.innerHTML, /2027-01-09/);
  if (excluded) {
    assert.match(page.els.restrictionList.innerHTML, /25% 不计入/);
    assert.match(page.renderAdditionalCodes(row), /301 9903\.88\.01 25% 已排除 · 不计入/);
    assert.doesNotMatch(page.els.additionalDutySplit.innerHTML, /9903\.88\.01|99038801/);
  } else {
    assert.match(page.renderAdditionalCodes(row), /9903\.88\.01 \+25%（条件豁免待确认）/);
    assert.doesNotMatch(page.renderAdditionalCodes(row), /已排除/);
  }
}

const conditionsPage=await openPage({date:"2027-01-10T04:59:59Z"});
for (const [digits,key,base,rate] of [
  ["8516290090","electricFireplaceUpTo55kg","9903.88.03",25],
  ["3913100000","sodiumAlginateResin","9903.88.15",7.5],
  ["8436800090","animalFeedingMachine","9903.88.01",25],
  ["8436990090","animalFeedingMachinePart","9903.88.01",25],
  ["8407909010","gasEngineDisplacement","9903.88.02",25]
]) {
  const {page}=conditionsPage;
  const row=await selectHts(page,digits);
  const toggle=async (checked,condition=key)=>page.handleUstrProductConditionChange({
    target:{closest:()=>({disabled:false,checked,dataset:{ustrProductCondition:condition}})}
  });
  const before=Number(page.els.additionalRate.value);
  const ordinary=page.els.generalRate.value;
  assert.ok(page.els.restrictionList.innerHTML.includes('data-ustr-product-condition="'+key+'"'),digits);
  assert.ok(page.els.surchargeBreakdown.textContent.includes(rate+"% 的产品排除条件待确认"),digits);
  assert.match(page.els.surchargeBreakdown.textContent,/今天截止/);
  await toggle(true,"airPurifierUnder36kg");
  assert.equal(Number(page.els.additionalRate.value),before);
  await toggle(true);
  assert.equal(Number(page.els.additionalRate.value),Number((before-rate).toFixed(6)),digits);
  assert.equal(page.els.generalRate.value,ordinary);
  assert.ok(page.els.surchargeBreakdown.textContent.includes(base+" 已由 9903.88.69 排除"));
  assert.ok(page.renderAdditionalCodes(row).includes(base+" "+rate+"% 已排除"));
  await toggle(false);
  assert.equal(Number(page.els.additionalRate.value),before);
}
conditionsPage.setDate("2027-01-10T05:00:00Z");
await conditionsPage.page.refreshEstimateDay();
assert.match(conditionsPage.page.els.surchargeBreakdown.textContent,/未自动续期/);
assert.doesNotMatch(conditionsPage.page.els.surchargeBreakdown.textContent,/产品排除条件待确认/);

const purifierPage = await openPage();
const purifierRow = await selectHts(purifierPage.page, "8421390115");
assertPurifier(purifierPage.page, purifierRow, false);
assert.match(purifierPage.page.els.surchargeBreakdown.textContent, /条件待确认/);
await confirmPurifier(purifierPage.page, true);
assertPurifier(purifierPage.page, purifierRow, true);
assert.match(purifierPage.page.els.restrictionList.innerHTML, /airPurifierUnder36kg" checked/);
await confirmPurifier(purifierPage.page, false);
assertPurifier(purifierPage.page, purifierRow, false);
await confirmPurifier(purifierPage.page, true);
const neighboringPurifier = await selectHts(purifierPage.page, "8421390190");
assert.doesNotMatch(purifierPage.page.renderAdditionalCodes(neighboringPurifier), /已排除/);
assert.doesNotMatch(purifierPage.page.els.restrictionList.innerHTML, /data-ustr-product-condition/);
assertPurifier(purifierPage.page, await selectHts(purifierPage.page, "8421390115"), true);
for (const date of ["2026-11-09T12:00:00Z", "2026-11-10T12:00:00Z", "2027-01-10T04:59:59.999Z"]) {
  const { page } = await openPage({ date });
  const row = await selectHts(page, "8421390115");
  await confirmPurifier(page, true);
  assertPurifier(page, row, true);
}
for (const options of [{ date: "2027-01-10T05:00:00Z" }, { origin: "Canada" }, { missingHeading: true }]) {
  const { page } = await openPage(options);
  const row = await selectHts(page, "8421390115");
  await confirmPurifier(page, true);
  assert.equal(page.els.surchargeRate.textContent, options.origin ? "25%" : "37.5%", "Confirmation cannot bypass legal dates, origin or official evidence; China-only 12.5% is not added for Canada");
  assert.doesNotMatch(page.renderAdditionalCodes(row), /已排除/);
}
const missingPurifier = await openPage({ missingHeading: true });
await selectHts(missingPurifier.page, "8421390115");
await confirmPurifier(missingPurifier.page, true);
missingPurifier.fixture.missingHeading = false;
await missingPurifier.page.loadUstrExclusionRows(true);
assertPurifier(missingPurifier.page, await selectHts(missingPurifier.page, "8421390115"), true);

{
  const {page,setDate,fixture} = await openPage();
  const row = await selectHts(page, "3923210095");
  page.state.visibleRows = [row];
  const manifest = await page.loadStaticData("manifest.json");
  setDate(manifest.generatedAt);
  const {els,state} = page;
  for (const [origin, code] of [["VN","9903.05.84"],["IN","9903.05.44"],["CA","9903.05.29"],["MX","9903.05.55"]]) {
    await page.changeOrigin(origin);
    assert.doesNotMatch(els.restrictionList.innerHTML, /9903\.88|9903\.05\.31/);
    assert.equal(els.calcTab.disabled,false);
    assert.equal(state.currentResult,null);
    assert.equal(els.additionalRate.value,"0");
    assert.equal(els.originScenario.value,"pending");
    assert.equal(els.originValue.value,"");
    assert.equal(els.combinedRate.textContent,"待核");
    if (!reviewedOriginEdition(manifest.release.name)) {
      assert.match(els.originMessage.textContent,/版本/);
      continue;
    }
    assert(els.restrictionList.innerHTML.includes(code),els.restrictionList.innerHTML);
    assert(els.restrictionList.innerHTML.includes("release="+manifest.release.name+"&amp;filename=Chapter%2099#page=566"));
    els.originValue.value = "10000";
    page.renderOriginEstimate();
    assert.equal(els.originBase.textContent,"$300.00");
    assert.equal(els.originTotal.textContent,"待核");
    els.originScenario.value = "charge";
    page.renderOriginEstimate();
    assert.equal(els.combinedRate.textContent,origin==="VN" ? "15.5%" : "13%");
    assert.equal(els.originTotal.textContent,origin==="VN" ? "$1,550.00" : "$1,300.00");
    els.originScenario.value = "usmca";
    page.renderOriginEstimate();
    if (origin==="CA" || origin==="MX") {
      assert(els.restrictionList.innerHTML.includes(origin==="CA" ? "9903.05.93" : "9903.05.94"));
      assert.equal(els.originTotal.textContent,"$0.00");
      assert.equal(els.generalTitle.textContent,"协定情形");
    } else assert.equal(els.originTotal.textContent,"待核");
  }
  if (reviewedOriginEdition(manifest.release.name)) {
    setDate(new Date(Date.parse(manifest.htsFetchedAt)+24*3600000).toISOString());
    page.renderOriginEstimate();
    assert.match(els.originDate.textContent,/历史快照/);
    state.syncSources = manifest.sources.map(s=>s.id==="chapter99" ? {...s,state:{status:"error"}} : s);
    page.renderOriginEstimate();
    assert.equal(els.originTotal.textContent,"—");
    assert.match(els.originMessage.textContent,/刷新/);
    state.syncSources = null;
    page.staticRuntime.cache.delete("chapter99.json");
    fixture.unavailable = ["chapter99.json"];
    await page.changeOrigin("CA");
    assert.match(els.originMessage.textContent,/失败/);
    assert.equal(els.originTotal.textContent,"—");
    fixture.unavailable = [];
    await Promise.all([page.changeOrigin("VN"),page.changeOrigin("IN")]);
    assert.equal(state.origin,"IN");
    assert.equal(state.originReport.code,"9903.05.44");
    assert.equal(els.originScenario.value,"pending");
    assert.doesNotMatch(els.restrictionList.innerHTML,/越南|9903\.05\.84/);
  }
  setDate("2026-11-20T12:00:00.000Z");
  await page.changeOrigin("CN");
  assert.equal(els.calcTab.disabled,false);
  assert.equal(els.generalTitle.textContent,"普通税率");
  assert.equal(els.combinedTitle.textContent,"综合估算税率");
  assert.equal(els.surchargeRate.textContent,"12.5%");
}
console.log("USTR 301 UI checks passed: product confirmation, undo, exact scope, independent 12.5%/232 duties, extension, calculator, and refresh.");

// The tab can stay open past the last eligible U.S. calendar day.
for (const code of ["3923210095","8424909080","8421390115","3926909915"]) {
  const {page,setDate} = await openPage({date:"2027-01-10T04:59:59Z"});
  const row = await selectHts(page,code);
  if (code==="8421390115") await confirmPurifier(page,true);
  page.state.visibleRows = [row];
  const before = Number(page.els.additionalRate.value);
  const base = page.els.generalRate.value;
  assert.match(page.els.surchargeBreakdown.textContent,/已由 9903\.88\.69 排除/);
  assert.match(page.els.surchargeBreakdown.textContent,/今天截止/);
  setDate("2027-01-10T05:00:00Z");
  await page.refreshEstimateDay();
  assert.equal(Number(page.els.additionalRate.value),before+(code==="3926909915" ? 7.5 : 25),code);
  assert.equal(page.els.generalRate.value,base);
  assert.match(page.els.surchargeBreakdown.textContent,/未自动续期/);
  assert.doesNotMatch(page.els.surchargeBreakdown.textContent,/301 (25|7\.5)%（有豁免）/);
  assert.doesNotMatch(page.els.resultsBody.innerHTML,/已排除|条件豁免待确认/);
  assert.equal(page.state.currentResult.day,"2027-01-10");
  const request = page.state.additionalDutyRequestId;
  await page.refreshEstimateDay();
  assert.equal(page.state.additionalDutyRequestId,request);
}
const override = await openPage({date:"2027-01-10T04:59:59Z"});
await selectHts(override.page,"3923210095");
override.page.els.additionalRate.value="18";
override.setDate("2027-01-10T05:00:01Z");
await override.page.refreshEstimateDay();
assert.equal(override.page.els.additionalRate.value,"18");
assert.match(override.page.els.calcMessage.textContent,/手动附加税率/);
assert.equal(override.page.els.surchargeRate.textContent,"37.5%");

// Use a day inside the verified window even when a later snapshot is replayed.
const historical = await openPage({date:"2027-01-02T05:00:00Z"});
const legacyRecord = r=>{
  delete r.chapter99Periods;
  delete r.chapter99GeneratedAt;
  r.checks.ustr301.checkedAt="2027-01-02T04:55:00Z";
  r.checks.ustr301.notices=[];
};
historical.fixture.editReview=legacyRecord;
await historical.page.loadSyncStatus();
assert.match(historical.page.els.reviewStatus.innerHTML,/旧版记录，已对照/);
assertExcluded(historical.page,await selectHts(historical.page,"3923210095"));
assertSprayerExcluded(historical.page,await selectHts(historical.page,"8424909080"));
const hEls=historical.page.els;
for (const change of [
  r=>{legacyRecord(r); r.chapter99From="2024-06-14";},
  r=>{delete r.chapter99Periods;},
  r=>{r.chapter99Periods=null;},
  r=>{delete r.chapter99Periods["9903.88.69"];},
  r=>{r.chapter99GeneratedAt="other";},
  r=>{delete r.chapter99GeneratedAt;},
  r=>{r.chapter99Through="2027-01-12";},
  r=>{r.chapter99PeriodAgrees=false;},
  r=>{r.verified301Through="2026-12-01";},
  r=>{r.verified301Through="2027-01-20";},
  r=>{delete r.verified301Through;}
]) {
  historical.fixture.editReview=change;
  await historical.page.loadSyncStatus(true);
  assert.equal(hEls.surchargeRate.textContent,"50%");
  assert.equal(hEls.additionalRate.value,"50");
  assert.match(hEls.reviewStatus.innerHTML,/9903\.88\.69<\/b> 期限待核/);
  assert.match(hEls.surchargeBreakdown.textContent,/保留基础加征项/);
  assert.doesNotMatch(hEls.surchargeBreakdown.textContent,/已由 9903\.88\.69 排除/);
  delete historical.fixture.editReview;
  await historical.page.loadSyncStatus(true);
  assert.equal(hEls.surchargeRate.textContent,"25%");
}
historical.fixture.unavailable=["source-review.json"];
await historical.page.loadSyncStatus(true);
assert.equal(hEls.surchargeRate.textContent,"25%");
assert.match(hEls.surchargeBreakdown.textContent,/核对记录暂不可用.*第 99 章原文/);
console.log("301 legacy, missing evidence, conflicting bulletin, version and recovery checks passed.");
const live = await openPage({date:"2027-01-02T05:00:00Z"});
await live.page.loadSyncStatus();
const currentProduct = await selectHts(live.page,"3923210095");
assertExcluded(live.page,currentProduct);
const liveEls = live.page.els;
assert.match(liveEls.reviewStatus.innerHTML,/9903\.88\.69.*2024-06-15.*9903\.88\.70.*2024-01-01/);
live.fixture.editReview=r=>{ delete r.chapter99Periods["9903.88.70"]; r.chapter99PeriodAgrees=false; };
await live.page.loadSyncStatus(true);
assertExcluded(live.page,currentProduct);
assert.match(liveEls.reviewStatus.innerHTML,/9903\.88\.70<\/b> 期限待核/);
assert.doesNotMatch(liveEls.surchargeBreakdown.textContent,/9903\.88\.70/);
const unchanged = live.page.state.additionalDutyRequestId;
await live.page.loadSyncStatus(true);
assert.equal(live.page.state.additionalDutyRequestId,unchanged);
live.fixture.editReview=r=>{ r.chapter99Periods["9903.88.69"].through="2027-01-15"; };
liveEls.additionalRate.value="18";
await live.page.loadSyncStatus(true);
assert.match(liveEls.surchargeBreakdown.textContent,/保留基础加征项/);
assert.equal(liveEls.surchargeRate.textContent,"37.5%");
assert.equal(liveEls.additionalRate.value,"18");
assert.match(liveEls.calcMessage.textContent,/已保留手动附加税率/);
live.fixture.unavailable=["source-review.json"];
await live.page.loadSyncStatus(true);
assert.equal(liveEls.surchargeRate.textContent,"37.5%");
live.fixture.unavailable=[];
delete live.fixture.editReview;
await live.page.loadSyncStatus(true);
assert.equal(liveEls.surchargeRate.textContent,"12.5%");
assert.equal(liveEls.additionalRate.value,"18");
const duplicatePage=await openPage();
duplicatePage.fixture.duplicate="9903.88.69";
await duplicatePage.page.loadUstrExclusionRows(true);
await selectHts(duplicatePage.page,"3923210095");
assert.equal(duplicatePage.page.els.surchargeRate.textContent,"37.5%");
assert.match(duplicatePage.page.els.surchargeBreakdown.textContent,/保留基础加征项/);
const notesPage=await openPage({date:sourceReview.checks.section232.checkedAt});
await notesPage.page.loadSyncStatus();
const initiallyPending=()=>notesPage.page.state.syncSources.find(s=>s.id==="section232").audit.pending232;
if (initiallyPending()?.some(item=>item.code==="8479909510" && item.level==="parent")) {
  await selectHts(notesPage.page,"8479909510");
  const initialCount=initiallyPending().length;
  const amount=notesPage.page.els.surchargeRate.textContent;
  notesPage.fixture.editReview=r=>{r.checks.section232.release="mismatch";};
  await notesPage.page.loadSyncStatus(true);
  assert.ok(initiallyPending().every(row=>row.level==="unavailable"));
  assert.match(notesPage.page.els.surchargeBreakdown.textContent,/第 99 章比对暂不可用/);
  assert.equal(notesPage.page.els.surchargeRate.textContent,amount);
  delete notesPage.fixture.editReview;
  await notesPage.page.loadSyncStatus(true);
  assert.equal(initiallyPending().length,initialCount);
  assert.match(notesPage.page.els.surchargeBreakdown.textContent,/仅上级税目列名/);
  assert.equal(notesPage.page.els.surchargeRate.textContent,amount);
}
const renumber = await openPage();
for (const [previous,first,second] of [
  ["3921.19.0000","3921190010","3921190090"],
  ["8413.91.9010","8413919015","8413919041"],["8413919055","8413919020","8413919044"],
  ["8413919060","8413919029","8413919044"],["8413919096","8413919059","8413919099"],
  ["8479899599","8479899510","8479899597"],["8479909596","8479909510","8479909591"],
  ["8708295160","8708295150","8708295190"],["8707100040","8707100030","8707100090"]
]) {
  const {page} = renumber;
  await page.search(previous);
  const html = page.els.searchGuide.innerHTML;
  assert.equal(page.state.selected,null);
  assert.equal(page.state.currentResult,null);
  assert.ok(html.includes('data-successor="'+first+'"') && html.includes('data-successor="'+second+'"'),previous+" "+page.els.emptyState.textContent);
  assert.match(html,/USITC 换号表第/);
  assert.ok(html.includes(previous.startsWith("3921") ? "2025-01-01" : "2026-07-01"));
}
// A 2026 index must still find the existing number. Only offer replacements
// if the loaded index has retired it and actually contains the new numbers.
for (const [old, next] of [
  ["7616995190",["7616995155","7616995191"]],["8536908585",["8536908540","8536908590"]],
  ["7306505050",["7306505055","7306505065"]],["7306505070",["7306505075"]],
  ["9506910010",["9506910012","9506910015"]],["9506910020",["9506910022","9506910025"]],
  ["9506910030",["9506910035","9506910045","9506910050","9506910060","9506910070"]]
]) {
  const {page}=renumber;
  const release=(await page.loadStaticData("manifest.json")).release.name;
  if (!reviewedOriginEdition(release)) continue;
  await page.search(old,true);
  if (release==="2026HTSRev24") {
    assert.equal(page.state.selected?.htsno.replaceAll(".",""),old);
  } else {
    assert.equal(page.state.selected,null);
    assert.equal(page.state.currentResult,null);
    assert.match(page.els.searchGuide.innerHTML,/2027-01-01/);
    assert.deepEqual([...page.els.searchGuide.innerHTML.matchAll(/data-successor="(\d+)"/g)].map(m=>m[1]),next);
  }
}
renumber.fixture.hideCode="8413919041";
await renumber.page.search("8413919010",true);
assert.doesNotMatch(renumber.page.els.searchGuide.innerHTML,/data-successor="8413919041"/);
assert.match(renumber.page.els.searchGuide.innerHTML,/部分后续号/);
for (const [previous, date, next] of [
  ["3907600030","2017 年",["3907610010","3907610050","3907690010","3907690050"]],
  ["8202390000","2011-01-01",["8202390010","8202390040","8202390070"]],
  ["0306170003","2021-07-01",["0306170004","0306170017"]],
  ["0306.17.00.40","2021-07-01",["0306170041","0306170042"]],
  ["8517700000","2022-01-27",["8517710000","8517790000"]],
  ["8541900000","2026-02-01",["8541900010","8541900080"]],
  ["8708295060","2022-01-27",["8708295150","8708295190"]]
]) {
  const {page}=renumber;
  await page.search(previous,true);
  const text=page.els.searchGuide.innerHTML;
  assert.equal(page.state.selected,null);
  assert.equal(page.state.currentResult,null);
  assert.ok(text.includes(date));
  assert.deepEqual(Array.from(text.matchAll(/data-successor="(\d+)"/g),x=>x[1]),next);
  if (previous==="8708295060") assert.match(text,/8708295160 于 2026-07-01/);
}
if (legacyAudit.review?.some(r=>r.code==="8414596090" && !r.transfer)) {
  const {page}=renumber;
  await page.search("8414.59.60.90");
  assert.match(page.els.searchGuide.innerHTML,/尚未核实后续税号/);
  assert.match(page.els.searchGuide.innerHTML,/A-570-967/);
  assert.equal(page.state.selected,null);
  assert.equal(page.state.currentResult,null);
  await page.changeOrigin("VN");
  assert.doesNotMatch(page.els.searchGuide.innerHTML,/A-570|C-570/);
  await page.changeOrigin("CN");
  assert.match(page.els.searchGuide.innerHTML,/C-570-968/);
  await page.search("0306170003");
  assert.equal(page.state.legacyLookup,null);
  assert.doesNotMatch(page.els.searchGuide.innerHTML,/C-570-968/);
}
console.log("Verified Eastern rollover, manual rate preservation, HTS transfers and cross-year navigation.");

const reconnect = await openPage();
reconnect.fixture.networkError = true;
let requestsBefore = reconnect.fetches.length;
const file = "manifest.json";
const [firstRead,sharedRead] = await Promise.all([reconnect.page.loadStaticData(file,true),reconnect.page.loadStaticData(file)]);
assert.equal(firstRead,sharedRead);
assert.equal(reconnect.fetches.length-requestsBefore,2);
reconnect.fixture.httpError=404;
requestsBefore=reconnect.fetches.length;
await assert.rejects(reconnect.page.loadStaticData(file,true),/404/);
assert.equal(reconnect.fetches.length-requestsBefore,1);
reconnect.fixture.httpError=0;
assert.equal((await reconnect.page.loadStaticData(file)).generatedAt,firstRead.generatedAt);

for (const missing of ["adcvd.json","ita-cases.json"]) {
  const {page,fixture} = await openPage();
  fixture.unavailable=[missing];
  const warning = missing==="adcvd.json" ? /基础表不可用/ : /ITA 案件库不可用/;
  page.els.companySearch.value="";
  page.els.caseSearch.value="3921190090";
  await page.loadCasePanel();
  assert.match(page.els.caseCount.textContent,warning);
  assert.match(page.els.caseResults.innerHTML,/A-570-899/);
  await selectHts(page,"3921190090");
  assert.match(page.els.adMatches.innerHTML,/A-570-899/);
  assert.match(page.els.adMatches.innerHTML,warning);
  assert.match(page.state.adAlert,warning);
  assert.equal(page.els.adCvdRate.value,"0");
  fixture.unavailable=[];
  await selectHts(page,"3921190090");
  assert.doesNotMatch(page.els.adMatches.innerHTML,warning);
}
const offlineCases=await openPage();
offlineCases.fixture.unavailable=["adcvd.json","ita-cases.json"];
await assert.rejects(offlineCases.page.api("/api/adcvd?hts=3921190090"),/均不可用/);
await offlineCases.page.loadCasePanel();
assert.match(offlineCases.page.els.caseCount.textContent,/读取失败/);

const casesPage=(await openPage()).page;
casesPage.els.companySearch.value="";
casesPage.els.caseSearch.value="A-570-899";
await casesPage.loadCasePanel();
assert.match(casesPage.els.caseResults.innerHTML,/A-570-899/);
assert.match(casesPage.els.caseResults.innerHTML,/3921190090/);
casesPage.els.caseSearch.value="8708.29.5150";
casesPage.renderCasePanel();
const links=casesPage.state.caseRows.filter(r=>r.hints.includes("8708295150"));
await selectHts(casesPage,"8708295150");
for(const row of links) {
  assert.ok(casesPage.els.adMatches.innerHTML.includes(row.id));
  assert.ok(casesPage.els.caseResults.innerHTML.includes(row.id));
  assert.ok(casesPage.els.adMatches.innerHTML.includes(row.scopeUrl));
  assert.match(casesPage.els.adMatches.innerHTML,/USITC 换号表/);
}
assert.equal(casesPage.els.adCvdRate.value,"0");
await selectHts(casesPage,"8708295190");
assert.doesNotMatch(casesPage.els.adMatches.innerHTML,/旧号 8708\.29\.5160 → 8708\.29\.5190/);
console.log("Case search and AD/CVD notices verified without transferring rates.");

const depositsPage=(await openPage()).page;
depositsPage.els.caseSearch.value="A-570-223";
depositsPage.els.companySearch.value="Ningbo Scarman Auto Parts";
await depositsPage.loadCasePanel();
const reviewTruck=depositsPage.state.caseRows.find(r=>r.id==="A-570-223")?.deposit;
if (reviewTruck && !reviewTruck.paused) {
  const html=depositsPage.els.caseResults.innerHTML;
  assert.match(html,/生产商　Ningbo Scarman Auto Parts/);
  assert.match(html,/出口商　Ningbo Scarman International Trading/);
  assert.match(html,/公告保证金率 49\.38%/);
  assert.match(html,/倾销幅度 49\.56%/);
  assert.match(html,/2026-22353\.htm/);
  assert.doesNotMatch(html,/107\.41%|Golden Sun|Cixi City/);
}
depositsPage.els.companySearch.value="A missing enterprise XYZ";
depositsPage.renderCasePanel();
assert.match(depositsPage.els.caseResults.innerHTML,/没有匹配/);
assert.doesNotMatch(depositsPage.els.caseResults.innerHTML,/\d%/);
await selectHts(depositsPage,"8708295150");
const amounts=depositsPage.els;
assert.equal(amounts.adCvdRate.value,"0");
assert.equal(amounts.cvdRate.value,"0");
if (reviewTruck && !reviewTruck.paused && /A-570-223/.test(amounts.adMatches.innerHTML))
  assert.match(amounts.adMatches.innerHTML,/公告保证金率 49\.38%/);
const dollars=()=>Number(amounts.totalDuty.textContent.replace(/[$,]/g,""));
const noDeposit=dollars();
assert.ok(Number.isFinite(noDeposit));
amounts.adCvdRate.value="5.125";
amounts.cvdRate.value="2.5";
depositsPage.calculate();
assert.equal(dollars(),noDeposit+762.5);
assert.match(amounts.taxBreakdown.innerHTML,/反倾销保证金[\s\S]*?\$512\.50/);
assert.match(amounts.taxBreakdown.innerHTML,/反补贴保证金[\s\S]*?\$250\.00/);
amounts.adCvdRate.value="0";
depositsPage.calculate();
assert.equal(dollars(),noDeposit+250);
assert.doesNotMatch(amounts.taxBreakdown.innerHTML,/反倾销保证金/);
amounts.cvdRate.value="-1";
depositsPage.calculate();
assert.equal(amounts.totalDuty.textContent,"—");
depositsPage.showSearchPrompt();
assert.equal(amounts.cvdRate.value,"0");
console.log("Company filter, AD / CVD cash deposit breakdown, negative input and clearing verified.");

const issuePage=await openPage();
const issueFields=issuePage.page.els;
issueFields.companySearch.value="";
for (const [status,message] of [["inactive",/标为停用/],["newer",/1234567/],["offline",/未能完整核实/]]) {
  issuePage.fixture.cbpIssue=status;
  issueFields.caseSearch.value="C-570-915-004";
  await issuePage.page.loadCasePanel();
  assert.match(issueFields.caseResults.innerHTML,message);
  assert.doesNotMatch(issueFields.caseResults.innerHTML,/76\.07%/);
  assert.match(issueFields.caseResults.innerHTML,/暂停展示/);
}
issuePage.fixture.cbpIssue="";
issueFields.caseSearch.value="A-570-016-183";
await issuePage.page.loadCasePanel();
assert.match(issueFields.caseResults.innerHTML,/已停用/);
assert.doesNotMatch(issueFields.caseResults.innerHTML,/76\.46%/);
const weightPage=(await openPage()).page;
const fields=weightPage.els;
fields.companySearch.value="Ningxia Huahui";
fields.caseSearch.value="A-570-904";
await weightPage.loadCasePanel();
const carbon=weightPage.state.caseRows.find(r=>r.id==="A-570-904")?.deposit;
if (carbon && !carbon.paused) {
  assert.match(fields.caseResults.innerHTML,/0\.96 美元\/公斤/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/0\.96%|undefined%|倾销幅度/);
}
fields.companySearch.value="";
fields.caseSearch.value="C-570-915";
weightPage.renderCasePanel();
const accessible=id=>weightPage.state.caseRows.some(r=>r.id===id && r.deposit && !r.deposit.paused);
if (accessible("A-570-967") && accessible("C-570-968")) {
  fields.caseSearch.value="6296403";
  weightPage.renderCasePanel();
  assert.match(fields.caseResults.innerHTML,/微通道换热器/);
  assert.match(fields.caseResults.innerHTML,/A-570-967/);
  assert.match(fields.caseResults.innerHTML,/C-570-968/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/86\.01%|164\.29%/);
  fields.caseSearch.value="C570968163";
  weightPage.renderCasePanel();
  assert.match(fields.caseResults.innerHTML,/生产商或出口商　Ningbo Lianda Winch/);
  assert.match(fields.caseResults.innerHTML,/CBP 6296403 范围裁定/);
  assert.match(fields.caseResults.innerHTML,/保证金率 164\.29%/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/86\.01%|C-570-968-162/);
  fields.caseSearch.value="A-570-967-000";
  fields.companySearch.value="ZZF Fence";
  weightPage.renderCasePanel();
  assert.match(fields.caseResults.innerHTML,/出口商　ZZF Fence Technology/);
  assert.match(fields.caseResults.innerHTML,/保证金率 86\.01%/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/164\.29%|Damco China/);
  fields.companySearch.value="";
}
if (accessible("C-570-915")) {
  for (const query of ["C-570-915-004","6335406"]) {
    fields.caseSearch.value=query;
    weightPage.renderCasePanel();
    assert.match(fields.caseResults.innerHTML,/CBP 6335406 原文/);
    assert.match(fields.caseResults.innerHTML,/CBP 指令保证金率 76\.07%/);
    assert.match(fields.caseResults.innerHTML,/C-570-915-004/);
    assert.doesNotMatch(fields.caseResults.innerHTML,/undefined/);
  }
} else assert.doesNotMatch(fields.caseResults.innerHTML,/76\.07%/);
if (accessible("C-570-229")) {
  fields.caseSearch.value="C-570-229-002";
  weightPage.renderCasePanel();
  assert.match(fields.caseResults.innerHTML,/Shougang Jingtang/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/Shougang Holding|C-570-229-000/);
}
if (accessible("C-570-221")) {
  fields.caseSearch.value="C-570-221";
  weightPage.renderCasePanel();
  assert.match(fields.caseResults.innerHTML,/6331401.*停止暂停清算/);
  assert.doesNotMatch(fields.caseResults.innerHTML,/103\.49%/);
}
await selectHts(weightPage,"3802100010");
const totalWeightTest=()=>Number(fields.totalDuty.textContent.replace(/[$,]/g,""));
const beforeKg=totalWeightTest();
assert.ok(Number.isFinite(beforeKg));
fields.adBasis.value="kg";
fields.adCvdRate.value="0.96";
weightPage.calculate();
assert.equal(fields.totalDuty.textContent,"—");
fields.adWeightKg.value="125";
weightPage.calculate();
assert.equal(totalWeightTest(),beforeKg+120);
assert.match(fields.taxBreakdown.innerHTML,/125 kg × \$0\.96\/kg/);
fields.cvdRate.value="2";
weightPage.calculate();
assert.equal(totalWeightTest(),beforeKg+320);
fields.adWeightKg.value="-5";
weightPage.calculate();
assert.equal(fields.totalDuty.textContent,"—");
weightPage.showSearchPrompt();
assert.equal(fields.adWeightKg.value,"0");
assert.equal(fields.adBasis.value,"percent");
assert.equal(fields.adCvdRate.value,"0");
console.log("Verified exporter-specific USD/kg, missing/negative weight, CVD independence and unit reset.");

// A full checkout contains chapters that the isolated Pages replay cannot read.
assert.deepEqual([...requestedChapters].filter(name=>!replayFiles.includes(name)),[],
  "Add new UI test chapters to the deployment replay download list");
