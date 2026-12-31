import { compareBulletins } from "./flag-review.js";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { noteLabels, transfers, chapter99Pdf, notePdf } from "../public/hts-transfers.js";
import { VALID_TO, ustrPeriods, periodAgrees } from "../public/ustr-301-exclusion-engine.js";

const dir = new URL("../public/data/", import.meta.url);
const read = async file => JSON.parse(await readFile(new URL(file + ".json", dir), "utf8"));
const write = (file, value) => writeFile(new URL(file + ".json", dir), JSON.stringify(value) + "\n");
const hash = value => createHash("sha256").update(value).digest("hex");
const references = {
  epaFlags: [
    ["https://www.epa.gov/importing-vehicles-and-engines", /vehicle/i],
    ["https://www.epa.gov/compliance/importing-and-exporting-pesticides-and-devices", /pesticide/i]
  ],
  fdaFlags: [["https://www.fda.gov/industry/import-basics/harmonized-tariff-schedule-and-fd-flags", /FD1\b.*FD2\b.*FD3\b.*FD4\b/i]]
};

async function python(name, ...args) {
  const { stdout } = await promisify(execFile)(process.env.PYTHON || "python", ["scripts/" + name, ...args], {
    cwd: new URL("../", import.meta.url), timeout: 240000, maxBuffer: 12000000,
    env: { ...process.env, PYTHONIOENCODING: "utf8" }
  });
  return JSON.parse(stdout);
}

async function guidance([url, expected]) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok || new URL(response.url).origin !== new URL(url).origin)
    throw Error("Unexpected agency response "+response.status);
  const body = (await response.text()).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || "";
  const text = body.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (text.length < 300 || !expected.test(text)) throw Error("unexpected reference page");
  return { url, digest: hash(text) };
}

export function diffKeys(before, after) {
  const old = new Set(before), next = new Set(after);
  return { added: [...next].filter(k => !old.has(k)), removed: [...old].filter(k => !next.has(k)) };
}

export async function policyKeys(selected) {
  const result = {};
  if (selected.includes("hts")) {
    const rows = (await read("chapter99")).value;
    result["Chapter 99 税率"] = rows.filter(r => r.htsno).map(r => r.htsno + " " + r.general);
    result["301 / 232 条款原文"] = rows.filter(r => /^9903\./.test(r.htsno))
      .map(r => r.htsno + " " + (r.descriptionEn || r.description || "").replace(/\s+/g, " ").trim());
    result["301 映射"] = (await read("china-tariffs-301")).entries.map(r => r.hts + "/" + r.chapter99);
  }
  if (selected.includes("section232")) {
    result["232 映射"] = (await read("section232")).entries.map(r => r.hts + "/" + r.chapter99);
    const vehicles = (await read("section232-vehicle-parts")).lists;
    result["232 车辆"] = vehicles.flatMap(list => list.codes.map(r => list.id + "/" + r.hts));
    result["232 车辆征免条件"] = vehicles.map(list =>
      [list.id, list.chapter99, list.zeroDutyChapter99, list.rate, list.effectiveFrom].join("/"));
  }
  for (const [id,name] of [["epaFlags","epa"],["fdaFlags","fda"]]) {
    if (!selected.includes(id)) continue;
    const data = await read(name+"-flags");
    result[name.toUpperCase()+" 监管标记"] = Object.entries(data.codes)
      .flatMap(([code,rows])=>rows.map(r=>code+" / "+r.flag));
  }
  if (selected.includes("forcedLaborExemptions")) {
    const rules = Object.entries((await read("forced-labor-exemptions")).rules);
    result["301 排除条件"] = rules.flatMap(([key, rule]) => [
      [key, rule.matchType, rule.effectiveFrom, rule.effectiveTo, rule.conditionZh].join("/"),
      ...(rule.chapters || []).map(ch => key + "/章/" + ch),
      ...(rule.chapter99Codes || []).map(code => key + "/关联税项/" + code),
      ...(rule.items || []).map(item => key + "/商品/" + item.descriptionEn)
    ]);
    result["301 排除"] = rules
      .flatMap(([key, rule]) => (rule.codes || []).map(code => key + "/" + code));
  }
  return result;
}

export function exclusionBulletins(data) {
  if (!Number.isInteger(data?.count) || !Array.isArray(data.results) || data.results.length !== data.count ||
      data.results.some(d=>!d?.document_number || !d.title || !d.publication_date || !d.html_url) ||
      new Set(data.results.map(d=>d.document_number)).size !== data.count ||
      !data.results.some(d=>d.document_number==="2026-22925")) throw Error("Incomplete USTR notice history");
  return data.results.filter(doc=>doc.document_number!=="2026-22925" &&
    /china|9903\.88\.(?:69|70)|20\s*\((?:vvv|www)\)|notice of product exclusion extensions?|technology transfer,? intellectual property,? and innovation/i.test([doc.title,doc.abstract].join(" ")) &&
    /exclusion|extend|9903\.88\.(?:69|70)|20\s*\((?:vvv|www)\)/i.test([doc.title,doc.abstract].join(" ")))
    .map(doc=>({date:doc.publication_date,title:doc.title,url:doc.html_url}));
}

async function review301() {
  const params = new URLSearchParams({"conditions[agencies][]":"trade-representative-office-of-united-states",
    "conditions[publication_date][gte]":"2026-11-10", per_page:"100",order:"newest"});
  const result = {results:[]};
  for (let page=1;page<=10;page++) {
    params.set("page",String(page));
    const res = await fetch("https://www.federalregister.gov/api/v1/documents.json?"+params,{signal:AbortSignal.timeout(15000)});
    if (!res.ok) throw Error("USTR notices returned "+res.status);
    const body = await res.json();
    if (!Number.isInteger(body.count) || !Array.isArray(body.results)) throw Error("Invalid bulletin response");
    if (page > 1 && body.count !== result.count) throw Error("USTR notice count changed during pagination");
    result.count = body.count;
    result.results.push(...body.results);
    if (result.results.length>=result.count || !body.results.length) break;
  }
  const notices = exclusionBulletins(result);
  return {url:"https://www.govinfo.gov/content/pkg/FR-2026-11-10/html/2026-22925.htm",
    notices,count:result.count,text:"从 2026-11-10 起按标题及摘要筛查 USTR 公告 "+result.count+
      " 条，除已核实的延期通知外有 "+notices.length+" 条候选。新公告须复核，不自动延长排除期限。"};
}

export function section232Review(data, expectedRelease) {
  if (!notePdf(expectedRelease) || data?.release !== expectedRelease || ![chapter99Pdf, notePdf(expectedRelease)].includes(data.url))
    throw Error("Chapter 99 PDF not aligned with HTML release");
  const noteCounts = {};
  const rows = Object.keys(noteLabels).flatMap(note=>{
    const table = data.tables?.[note];
    if (!Array.isArray(table) || !table.length) throw Error("Missing Section 232 note " + note);
    if (new Set(table.map(([number])=>number)).size !== table.length)
      throw Error("Duplicate Section 232 reference in " + note);
    noteCounts[note] = table.length;
    return table.map(([number,page])=>{
      if (typeof number !== "string" || page >= 5000 || !/^\d{4}(?:\.\d{2}(?:\.\d{2}(?:\d{2})?)?)?$/.test(number) || !Number.isInteger(page) || page<=0)
        throw Error("Unrecognized Section 232 reference");
      return {number,note,page};
    });
  });
  const byCode = {};
  const find = code => rows.filter(row=>code.startsWith(row.number.replaceAll(".","")));
  for (const {previous,current} of transfers) {
    const before = find(previous);
    if (!before.length && !current.some(code=>find(code).length)) continue;
    byCode[previous] = before;
    for (const code of current) byCode[code] = find(code);
  }
  // Older read-only monitors use the stable URL as a source identifier.
  return {release:expectedRelease, url:chapter99Pdf, pdfUrl:data.url, partial:true, count:rows.length, noteCounts, byCode,
    text:expectedRelease + " · 核对第 99 章注释 16(c) 的全部 11 组金属清单及 33(g)、38(i) 车辆零件清单，共 " +
      rows.length + " 条列名。仅用于换号复核，未据此调整税率。"};
}

export async function updateReview(selected, before = {}, useExisting = false, htsUpdated = true, release) {
  const review = await read("source-review").catch(e => { if (e.code !== "ENOENT") throw e; return { checks: {}, changes: [] }; });
  const now = new Date().toISOString();
  async function check(key, task) {
    const prior = review.checks[key] || {};
    try {
      const data = await task(prior);
      review.checks[key] = { checkedAt: now, ...data };
    } catch (err) {
      console.warn("Official check failed", key, err.message.slice(0, 250));
      review.checks[key] = { ...prior, failedAt: now };
    }
  }
  if (selected.includes("hts") && htsUpdated) await check("ustr301", review301);
  if (selected.includes("section232")) {
    const previous = review.checks.section232;
    const keys = check => Object.entries(check.byCode).flatMap(([code,items]) =>
      items.map(item => code + " / 注 " + item.note + " / " + item.number));
    await check("section232", async () => {
      if (!htsUpdated) throw Error("No verified HTS snapshot for comparison");
      const expected = release || (await read("manifest")).release?.name;
      return section232Review(await python("section232-note-tables.py", "--release", expected), expected);
    });
    const latest = review.checks.section232;
    if (previous?.byCode && !latest.failedAt) {
      const diff = diffKeys(keys(previous), keys(latest));
      if (diff.added.length || diff.removed.length) {
        review.changes.unshift({key:"232 · 换号关联的第 99 章列名", at:now, added:diff.added.length,
          removed:diff.removed.length, examples:[...diff.added.slice(0,3).map(x=>"+ "+x),...diff.removed.slice(0,3).map(x=>"− "+x)]});
      }
    }
  }
  if (selected.includes("adcvd")) await check("adcvd", async () => {
    const data = useExisting ? await read("ita-cases") : await python("collect-ita-cases.py");
    if (!data.cases?.length || data.cases.some(r => !/^[AC]-570-\d{3}$/.test(r.case) || !(r.codes?.length || r.prefixes?.length))) throw Error("invalid ITA cases");
    const all = [...data.cases,...(data.withoutHts || [])];
    if (new Set(all.map(x=>x.case)).size !== all.length || all.length > data.candidateCount ||
        all.some(x=>!/^([AC])-570-\d{3}$/.test(x.case) || x.scope &&
          (!/^[a-f0-9]{64}$/.test(x.scope.digest) || !Array.isArray(x.scope.references) ||
           x.scope.references.some(code=>!/^\d{10}$/.test(code)))))
      throw Error("Invalid ITA case identity or written scope");
    if (!useExisting) await write("ita-cases", data);
    const base = new Set((await read("adcvd")).entries.flatMap(row => row.caseNumbers));
    const newCases = data.cases.filter(row => !base.has(row.case)).length;
    const searchable = new Set((await read("hts-search-index")).value.map(row => row.htsno.replace(/\D/g, "")));
    const pairs = data.cases.flatMap(row => row.codes);
    const matched = pairs.filter(code => searchable.has(code)).length;
    const retained = [...data.cases,...(data.withoutHts || [])].filter(row => row.retained).length;
    return { checkedAt: data.checkedAt, url: "https://access.trade.gov/adcvd", partial: true, count: data.cases.length,
      text: (data.discovery ? "联邦公报 " + data.discovery.from + " 至 " + data.discovery.through +
        " 筛查 " + data.discovery.documents + " 条公告，提取 " + data.discovery.dockets + " 个对华案号。" : "") +
        "ITA 列有税号 " + data.cases.length + " 个案号（其中仅八位子目 " + data.cases.filter(r=>!r.codes.length).length +
        " 个，基础库以外 " + newCases + " 个），另有 " + (data.withoutHts || []).length + " 个案件页未列税号。候选 " +
        data.candidateCount + " 个，最近轮查 " + data.attempted + " 个，访问或解析失败 " + Object.keys(data.failed).length +
        " 个，沿用旧记录 " + retained + " 个。十位税号共 " + pairs.length + " 条案号与税号关联，其中 " + matched + " 条可在本次 HTS 索引精确匹配。仅作范围复核。" +
        (data.discoveryError ? " 联邦公报发现新案失败。" : "") };
  });
  if (selected.includes("section122")) await check("section122", async () => {
    const history = (await read("policy-rules")).rules.find(r => r.code === "9903.03.01");
    const archived = Date.parse(history?.effectiveTo) <= Date.now();
    const annex = archived ? await read("annex-ii-official") : await python("parse-annex-ii.py");
    const rows = Object.keys(annex.rows);
    const diff = diffKeys((await read("section122-exclusions")).codes, rows);
    const conditional = rows.filter(code => annex.rows[code].condition).length;
    await write("annex-ii-official", { ...annex, comparison: diff });
    if (archived) {
      const params = new URLSearchParams({
        "conditions[term]": '"section 122" "surcharge"',
        "conditions[publication_date][gte]": history.effectiveTo.slice(0,10),
        order: "newest", per_page: 100
      });
      const response = await fetch("https://www.federalregister.gov/api/v1/documents.json?" + params,
        { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error("Notice check returned " + response.status);
      const documents = await response.json();
      if (!Array.isArray(documents.results)) throw Error("Invalid notice response");
      const notices = documents.results.filter(doc => /import surcharge|section 122 of the trade act|9903\.03\.01/i.test(
        [doc.title, doc.abstract].join(" "))).map(doc => ({title: doc.title, date: doc.publication_date, url: doc.html_url}));
      return { url: "https://www.federalregister.gov/documents/search?" + params, partial: true, count: rows.length, notices,
        text: "白宫 Annex II 已归档，保留 " + rows.length + " 行。联邦公报标题和摘要筛查到 " +
          notices.length + " 条后续候选，不自动启用临时税。" };
    }
    return { url: annex.url, partial: true, count: rows.length,
      text: "白宫 Annex II 原表 " + rows.length + " 行，含 " + conditional +
        " 行条件限制。按原始位数对比，本地独有 " + diff.removed.length + " 项，官方独有 " + diff.added.length +
        " 项。仅供历史复核，不据此启用临时税。" };
  });
  for (const [key, pages] of Object.entries(references)) {
    if (!selected.includes(key)) continue;
    await check(key, async prior => {
      let sources, fallback = false;
      try {
        sources = await Promise.all(pages.map(guidance));
      } catch (error) {
        if (key !== "fdaFlags") throw error;
        console.warn("FDA HTML reference unavailable, checking FDA manual:", error.message);
        sources = [await python("fda-reference.py")];
        fallback = true;
      }
      const active = new Set((await read("hts-search-index")).value.map(r=>r.htsno.replace(/\D/g,"")));
      const data = await read(key==="fdaFlags" ? "fda-flags" : "epa-flags");
      const cbp = await compareBulletins(key,data,active);
      const matches = cbp.samples.filter(r=>r.status==="agrees").length;
      const comparison = key==="fdaFlags" ? "CBP 公告抽查 " + cbp.samples.length + " 个十位税号，其中 " +
        matches + " 个与现行税号和源表标记一致。" : "CBP 公告仅核对 EPA 类别及标记变更数量，未逐号确认。";
      const changed = sources.some(item => prior.sources?.some(a => a.url === item.url && a.digest !== item.digest));
      const changedAt = changed ? now : prior.changedAt;
      return { ...cbp, sources, fallback, changedAt, url: sources[0].url, partial: true,
        text: (fallback ? "FDA 网页不可用，已核对官方操作手册中的 FD 标记。" : "已检查 " + sources.length + " 个官方说明页。") + comparison +
          (cbp.failedBulletins.length ? "有 " + cbp.failedBulletins.length + " 份 CBP 公告需重查。" : "") +
          "税号清单来自 CustomsInfo，未获 ACE 全量逐号确认。" +
          (changedAt ? " 说明页于 " + changedAt.slice(0,10) + " 检测到更新，请复核。" : "") };
    });
  }
  const after = await policyKeys(selected);
  for (const [key, values] of Object.entries(before)) {
    const diff = diffKeys(values, after[key]);
    if (diff.added.length || diff.removed.length) {
      review.changes.unshift({ key, at: now, added: diff.added.length, removed: diff.removed.length,
        examples: [...diff.added.slice(0, 3).map(x => "+ " + x), ...diff.removed.slice(0, 3).map(x => "− " + x)].map(x => x.slice(0, 165)) });
    }
  }
  review.changes = review.changes.slice(0, 20);
  review.verified301Through = VALID_TO;
  const chapter = await read("chapter99");
  review.chapter99GeneratedAt = chapter.generatedAt;
  review.chapter99Periods = ustrPeriods(chapter.value);
  // Preserve the legacy fields for readers which only monitor 9903.88.69.
  const period = review.chapter99Periods["9903.88.69"];
  review.chapter99Through = period?.through || null;
  review.chapter99From = period?.from || null;
  review.chapter99PeriodAgrees = Object.keys(review.chapter99Periods).every(code => periodAgrees(review.chapter99Periods, code));
  await write("source-review", review);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await updateReview(["section122", "adcvd", "epaFlags", "fdaFlags"], {}, process.argv.includes("--use-existing"));
}
