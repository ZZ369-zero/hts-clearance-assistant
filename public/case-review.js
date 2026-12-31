import { scopeEvidence } from "./adcvd-evidence.js?v=20261230-4";
// The case index exposes evidence references only, never an applicable rate.
import { scopeRulingFor, caseAlert, companyRows, tableFor, subcaseNumber, instructionFor, depositReview, depositProductName } from "./deposit-review.js?v=20261231-14";
import { noticeFor, dispositionFor } from "./notice-hts.js?v=20261231-7";

const docket = /^[AC]-570-\d{3}$/;
const published = /^https:\/\/www\.federalregister\.gov\/documents\/(\d{4})\/(\d{2})\/(\d{2})\/(\d{4}-\d+)\/[\w-]+$/;
const unique = values=>[...new Set(values)].sort();
export function latestReference(record) {
  const match = published.exec(record?.notice);
  if (!match || !docket.test(record.case) || !match[4].startsWith(match[1]+"-")) return null;
  const date=match.slice(1,4).join("-");
  const stamp=Date.parse(date);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(date)
    ? {date,url:record.notice,number:match[4]} : null;
}

// 484(f), July 2026, p.69. Both Commerce appendices use 8708.29.5160.
// Only the new tonneau-cover branch is a lead. A new docket event or a
// different scope invalidates the bridge until the new text is reviewed.
export function reviewedTruckCover(record) {
  if (record?.retained || record?.product !== "Truck Bed Covers") return null;
  const ref = latestReference(record);
  if (!ref) return null;
  const ad = record.case === "A-570-223" && noticeFor(record);
  const cvd = record.case === "C-570-224" && !record.noHts &&
    ref.number === "2026-25276" && ref.date==="2026-12-14" &&
    record.scope?.digest === "ba35a54b2c6e0374096f933c7a781c8b845147ebadc2ee9dd6c5ff6a1cf2b96f" &&
    record.codes?.length===1 && record.codes[0]==="8708295160" && !record.prefixes?.length;
  if (!ad && !cvd) return null;
  return {
    htsCode:"8708.29.5160", htsDigits:"8708295160", matchedHts:"8708.29.5150",
    matchedHtsDigits:"8708295150", matchLength:10,matchType:"scope-transfer",
    productZh:"皮卡货厢盖", productEn:record.product, caseNumbers:[record.case], orderTypes:[ad?"AD":"CVD"],
    notice:ad ? {date:ad.date,stage:"反倾销初裁",url:ad.url,followUp:ad.followUp}
      : {date:"2026-12-14",stage:"反补贴令",url:"https://www.govinfo.gov/content/pkg/FR-2026-12-14/html/2026-25276.htm"},
    reason:"公告引用旧号 8708.29.5160。按 USITC 换号及货厢盖描述提示，需核对安装后宽 45–75 英寸、长 55–100 英寸、配件申报方式及排除条款。请另核高顶厢盖及已受其他双反令覆盖的商品。未自动计税。"
  };
}

export function buildCaseIndex(local,ita,searchRows) {
  const numbers = searchRows.map(r=>String(r.htsno||"").replace(/\D/g,""));
  const active = new Set(numbers.filter(n=>n.length===10));
  const active8 = new Set(numbers.filter(n=>n.length>=8).map(n=>n.slice(0,8)));
  const current = new Set();
  for (const n of numbers) for (const length of [4,6,8,10]) current.add(n.slice(0,length));
  const ids = new Map();
  for (const entry of local.entries) for (const id of entry.caseNumbers || []) {
    if (!docket.test(id)) continue;
    const item=ids.get(id) || {id,names:[],codes:[]};
    if (entry.productZh) item.names.push(entry.productZh);
    item.codes.push(entry.htsDigits,...(entry.htsAliases||[]));
    ids.set(id,item);
  }
  const records = new Map();
  for (const r of [...ita.cases,...ita.withoutHts]) {
    if (!docket.test(r.case) || records.has(r.case)) throw Error("案号格式错误或重复");
    records.set(r.case,r);
  }
  const rows=[];
  for (const id of unique([...ids.keys(),...records.keys()])) {
    const r=records.get(id), base=ids.get(id);
    const disposition=dispositionFor(r), appendix=noticeFor(r);
    const transfer=ita.discoveryError ? null : reviewedTruckCover(r);
    const exact=unique((r?.codes||[]).filter(n=>active.has(n)));
    const prefixes=unique((r?.prefixes||[]).filter(n=>active8.has(n)));
    const reviewed=unique((r?.scope?.references||[]).filter(n=>active.has(n) && scopeEvidence(r,n)));
    const scope=reviewed.filter(n=>scopeEvidence(r,n).type==="scope");
    const exclusions=reviewed.filter(n=>scopeEvidence(r,n).type==="exclusion");
    const supplement=unique((appendix?.codes||[]).filter(n=>active.has(n)));
    const hints=transfer && active.has(transfer.matchedHtsDigits) ? [transfer.matchedHtsDigits] : [];
    const raw=unique([...(r?.unparsedNumbers||[]),...(r?.codes||[]).filter(n=>!active.has(n)),
      ...(r?.prefixes||[]).filter(n=>!active8.has(n)),...(appendix?.unresolved||[]),
      ...(appendix?.codes||[]).filter(n=>!active.has(n))]);
    const name=unique(base?.names||[]).join("、") || appendix?.productZh || transfer?.productZh || depositProductName(r);
    const subject=[name,r?.product].filter(Boolean).join(" / ");
    const refs=unique(base?.codes||[]);
    const retiredLocal=refs.filter(n=>!current.has(n));
    const stage=disposition?.title || transfer?.notice.stage || appendix?.stage || "";
    rows.push({id,subject,exact,prefixes,scope,exclusions,supplement,hints,raw,refs,retiredLocal,stage,
      official:"https://beta.trade.gov/adcvd?adcvdcase="+id,
      deposit:depositReview(r,ita,latestReference(r)),
      reference:latestReference(r), scopeUrl:disposition?.url || transfer?.notice.url || appendix?.url,
      retained:!!r?.retained, missingPage:!r, noHts:!!r?.noHts, historical:!!disposition,
      checked:r?.checkedAt?.slice(0,10), search:[id,subject,...refs,...exact,...prefixes,...reviewed,...supplement,...hints,...raw]
        .join(" ").replace(/[.]/g,"").toLowerCase()});
  }
  return rows;
}

export function filterCaseIndex(rows,input,company="") {
  const q=input.trim().replace(/[.]/g,"").toLowerCase();
  const exact = /^[ac]-570-\d{3}$/.test(q);
  const subcase=subcaseNumber(input);
  return rows.filter(r=>{
    const alert=caseAlert(r.deposit,input,company.trim());
    if (alert && (subcase || q===r.deposit.watch?.message || q===r.deposit.watch?.related)) return true;
    if (subcase) {
      if (company.trim()) return !!companyRows(r.deposit,company,subcase).length;
      return !!tableFor(r.deposit)?.rows.some(row=>row.caseId===subcase);
    }
    if (company.trim() && !alert && !companyRows(r.deposit,company).length) return false;
    if (q && (instructionFor(r.deposit)?.number===q || scopeRulingFor(r.deposit)?.number===q)) return true;
    return exact ? r.id.toLowerCase()===q : r.search.includes(q) ||
      (/^\d{10}$/.test(q) && r.prefixes.includes(q.slice(0,8)));
  });
}
