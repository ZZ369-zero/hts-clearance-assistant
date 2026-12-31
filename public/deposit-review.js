import { depositTables as commerceTables } from "./deposit-tables.js?v=20261231-9";
import { instructions, instructionTables } from "./cbp-instructions.js?v=20261231-14";
import { checkInstruction, cbpSummary } from "./cbp-watch.js?v=20261231-14";

const names = new Map([
  ["Aluminum Extrusions","铝型材"],
  ["Passenger Tires","乘用车及轻型卡车轮胎"],
  ["R-134a","制冷剂 R-134a"],
  ["Tapered Roller Bearings","圆锥滚子轴承"],
  ["Wooden Bedroom Furniture","木制卧室家具"],
  ["Monosodium Glutamate","谷氨酸钠（味精）"],
  ["Alloy and Certain Carbon Steel Threaded Rod","合金钢及特定碳钢螺纹杆"],
  ["Wooden Cabinets and Vanities","木制橱柜及浴室柜"],
  ["Wood Mouldings and Millwork Products","木线条及木制品"],
  ["Corrosion Inhibitors","缓蚀剂"],
  ["Pentafluoroethane (R-125)","五氟乙烷（R-125）"],
  ["Polyethylene Carrier Bags","聚乙烯购物袋"],
  ["Tin Mill Products","镀锡或镀铬钢板"],
  ["LWR Pipe","薄壁矩形钢管"],
  ["Solar Cells","晶体硅光伏电池"],
  ["Large Diameter Graphite Electrodes","大直径石墨电极"],
  ["Thermoformed Molded Fiber Products","热成型模塑纤维制品"],
  ["Overhead Door Counterbalance Torsion Springs","上滑门平衡扭簧"],
  ["Slag Pots","渣罐"],
  ["Methylene Diphenyl Diisocyanate","二苯基甲烷二异氰酸酯（MDI）"],
  ["Hard Empty Capsules","空心硬胶囊"],
  ["Float Glass Products","浮法玻璃制品"],
  ["Activated Carbon","活性炭"],
  ["Fiberglass Door Panels","玻璃纤维门板"],
  ["Hardwood and Decorative Plywood","硬木及装饰胶合板"],
  ["Lysine","赖氨酸"],
  ["Van-Type Trailers and Subassemblies Thereof","厢式挂车及其分总成"]
]);

export function depositProductName(record) {
  const table = depositTables[record?.case];
  return table && table.product === record.product ? names.get(record.product) || "" : "";
}

export const latestDepositSource = table=>table.followUp || table.amendment || table.source;

// Keep the original Commerce tables intact for reproducible FR verification.
// A subcase can only attach to the exact reviewed row, including its roles and unit.
function reconcile(id, table) {
  const cbp=instructions[id], latest=latestDepositSource(table);
  if (!cbp || cbp.notice!==latest.number || cbp.noticeDate!==latest.date) return null;
  const rows=table.rows.map(row=>({...row}));
  for (const [i,caseId,original] of cbp.matches || []) {
    if (JSON.stringify(rows[i])!==JSON.stringify(original) || !caseId.startsWith(id+"-")) return null;
    rows[i].caseId=caseId;
  }
  if (cbp.replacement) {
    if (id!=="A-570-220" || rows.length!==1 || rows[0].percent!=="95.61" ||
        rows[0].group!==cbp.replacement.group) return null;
    Object.assign(rows[0],cbp.replacement);
  }
  return {...table,cbp,rows,fromInstruction:Object.hasOwn(instructionTables,id) || !!cbp.replacement};
}

const originals = {...commerceTables,...instructionTables};
const depositTables = Object.fromEntries(Object.entries(originals).map(([id,t])=>[id,reconcile(id,t)]));

export function instructionFor(review) {
  const table=review && !review.paused && Object.hasOwn(depositTables,review.id) && depositTables[review.id];
  return table && table.cbp.notice===review.number ? table.cbp : null;
}

// A scope decision can apply to multiple dockets. Its number is searchable
// even when a newer instruction has suspended the historical rate table.
export function scopeRulingFor(review) {
  return review && Object.hasOwn(instructions,review.id) ? instructions[review.id].scopeRuling : null;
}

export function depositStage(table, ad) {
  return ({review:"行政复审终裁", preliminary:"初裁", final:"商务部终裁",
    order:ad ? "反倾销令" : "反补贴令"})[table.stage];
}

// Only pass the evidence key through /api/adcvd. Product matching must never
// supply a calculator rate. The UI looks up the pinned rows by this key.
export function depositReview(record, snapshot, reference, now=Date.now()) {
  const id = record?.case;
  const table = Object.hasOwn(depositTables,id) && depositTables[id];
  if (!table) return Object.hasOwn(originals,id) ? {id,paused:"指令与公告表版本不一致"} : null;
  const expected = latestDepositSource(table);
  const through = snapshot?.discovery?.through;
  const watch=checkInstruction(id,snapshot?.cbpStatus,now);
  const paused = reason => ({id,paused:reason,watch});
  if (watch.blocked) return paused(watch.reason);
  if (snapshot?.discoveryError !== false || record.retained || snapshot.failed?.[id] ||
      !Number.isFinite(Date.parse(record.checkedAt)) || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || !new Date(through).toISOString().startsWith(through) ||
      through < expected.date) {
    return paused("公告或案件页核查不完整");
  }
  if (reference?.number !== expected.number || reference.date !== expected.date ||
      snapshot.discovery.multipleLatest?.includes(id)) {
    return paused("案号关联公告有变化或有多份同日公告");
  }
  if (record.product !== table.product || (record.scope?.digest || "") !== table.scope ||
      (!table.scope && (!record.noHts || record.codes?.length || record.prefixes?.length))) {
    return paused("企业表对应的商品或案件范围有变化");
  }
  return {id,number:expected.number,through,watch,...(table.cbp.stopped ? {stopped:true} : {})};
}

export function tableFor(review) {
  const cbp = instructionFor(review);
  return cbp && !cbp.stopped ? depositTables[review.id] : null;
}

export function subcaseNumber(text) {
  const s=String(text || "").trim().toUpperCase().replaceAll("-","");
  return /^([AC])570(\d{3})(\d{3})$/.test(s) ? s.replace(/^([AC])570(\d{3})(\d{3})$/,"$1-570-$2-$3") : "";
}

function normalizeName(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
}

// Text search returns candidates, never a legal entity identification.
// In particular an unknown name may not resolve to an all-others rate.
export function companyRows(review, ...terms) {
  const table = tableFor(review);
  if (!table) return [];
  const ids = terms.map(subcaseNumber).filter(Boolean);
  const words = terms.filter(term=>term?.trim() && !subcaseNumber(term)).map(normalizeName);
  if (words.includes("")) return [];
  return table.rows.filter(row => !row.group && ids.every(id=>row.caseId===id) && words.every(word =>
    [row.company,row.producer,row.exporter].some(name=>normalizeName(name).includes(word))));
}

// Allow a lookup to surface a warning even when no amounts can be displayed.
export function caseAlert(review, query, company="") {
  if (!review || !Object.hasOwn(depositTables,review.id)) return "";
  const table=depositTables[review.id];
  if (!table) return "";
  const id=subcaseNumber(query);
  const matches=row=>!company || [row.exporter,row.producer,row.company].some(
    value=>value && normalizeName(company) && normalizeName(value).includes(normalizeName(company)));
  if (id && table.rows.some(row=>row.retired===id && matches(row)))
    return id+" 已停用，请按企业及入境日核对 CBP 消息 "+table.cbp.number+"，勿沿用旧号。";
  if (!review.paused) return "";
  if (id) return table.rows.some(row=>row.caseId===id && matches(row)) ? review.paused : "";
  return !company || table.rows.some(matches) ? review.paused : "";
}

// Summarize the same gates used on the product page, including dockets
// missing entirely from the current snapshot. Omit all monetary values.
export function depositAudit(snapshot, referenceFor, now=Date.now()) {
  const records = new Map([...snapshot.cases,...(snapshot.withoutHts || [])].map(r=>[r.case,r]));
  const paused = [], stopped = [];
  let available = 0, named = 0;
  for (const id of Object.keys(depositTables)) {
    const record = records.get(id);
    const review = depositReview(record,snapshot,referenceFor(record),now);
    if (review?.stopped) {
      stopped.push({id,reason:depositContext(id),message:instructionFor(review).number});
    } else if (!tableFor(review)) {
      paused.push({id,reason:review?.paused || "案件记录缺失"});
    } else {
      available++;
      named += companyRows(review).length;
    }
  }
  return {available,named,paused,stopped,cbp:cbpSummary(snapshot.cbpStatus,now)};
}

export function depositContext(id) {
  if (id === "A-570-967")
    return "本次复审列名的 18 家出口商按指令归入中国统一实体号。其他出口商须另查单独税率和入境日有效指令。";
  if (id === "C-570-968")
    return "本表按指令列明生产商或出口商。先核实产销组合是否另有适用率，双方各有单独率且不同时须核对取高规则。不得沿用反倾销案号。";
  if (id === "C-570-915")
    return "复审公告摘要与正文表格不一致。以下按 CBP 指令列示，仅对应 Hangzhou Ailong 所列子案。";
  if (id === "C-570-229")
    return "请区分 2026-06-17 起的暂停清算与 2026-12-04 起的保证金要求。范围已调整，另核损害裁定及后续征税令。";
  if (id === "A-570-992")
    return "本表仅列中国统一实体号。指令另列马来西亚案号，涉及第三国须核对原产地及实际申报号。";
  if (id === "C-570-980" || id === "C-570-189" || id === "A-570-219")
    return "本表只列中国案号。涉及第三国加工或装配时请复核原产地及对应的第三国子案号。" +
      (id==="C-570-189" ? "另见 CBP 消息 6302408。" : "");
  if (id === "C-570-107")
    return "Jiangsu Xiangsheng 的指令子案号位数不完整，暂未收录该条。请核对产销组合及其他企业条款。";
  if (depositTables[id]?.stage==="review" && depositTables[id].fromInstruction)
    return "仅列本次复审指令明确涉及的企业。其他企业须另查既有指令、关联关系和入境日。";
  if (id === "A-570-223")
    return "初裁于 2026-10-01 公布。11 月 2 日仅更正一组产销关系，修正追溯至 2026-10-01。所查 CBP 指令早于修正公告，暂不关联企业子案号。";
  if (id === "C-570-224")
    return "按本令，2026-11-28 至 12-06 为临时措施空档，12-07 恢复收取。更早的入境请查初裁及相关指令。";
  if (id === "A-570-904")
    return "2026-12-21 公布的复审结果按美元/公斤计收。附录 II 享单独率，附录 III 归入中国统一实体。此前已有单独率但本次未列名的出口商须核对原指令。";
  if (id === "A-570-186")
    return "下列两栏来自 2025 年终裁。2026 年征税令引用倾销幅度，终裁另列调整后保证金率，请按入境日核对 CBP 具体执行指令。";
  if (id === "A-570-220")
    return "初裁保证金率为 95.61%。自 2026-11-27 起，CBP 指令要求恢复按 98.79% 收取。此前入境另核。";
  if (id === "C-570-221")
    return "自 2026-11-27 起停止暂停清算，暂不展示原反补贴初裁比例。此前入境及后续恢复日期另核，反倾销仍须单独查询。";
  if (id === "A-570-228")
    return "这是商务部终裁表。须核对临时措施、损害裁定及后续征税令，不能仅凭终裁判断持续收取。";
  if (id === "A-570-200" || id === "A-570-227")
    return "公告明示保证金按表列倾销幅度收取。请复核入境日期、临时措施空档和后续指令。";
  if (["C-570-231","C-570-233","C-570-235","C-570-239"].includes(id))
    return "初裁要求分别核对生产商和出口商。两者均有单独税率且不同时取较高者，仅一方列名时按该方核查。";
  if (depositTables[id]?.stage==="preliminary")
    return "初裁可能受临时措施期限和后续裁定影响，请核对入境日。";
  return "公告日不能直接用作起征日。请核对 ITC 损害裁定公布日、临时措施空档及后续复审。";
}
