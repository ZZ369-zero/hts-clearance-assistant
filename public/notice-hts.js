// Reviewed HTS references in the scope appendices, including alternate classifications.
// Stages describe the cited notice only. They are not a current order or a deposit rate.
const tin = "7210110000 7210120000 7210500020 7210500090 7212100000 7212500000 7225990090 7226990180";
const carts = "8716805090 8716805010 8716905060";
const balloons = "9503000090 9505906000 9503000071 9503000073";
// Printed at 91 FR 72522 as 3404.91.5150, absent in the active HTS.
// Keep the literal reference for review. Never substitute the similar 3404.90.5150.
const disputed = new Set(["A-570-227/3404915150"]);
const scopes = [
  ["A-570-227","2026-11-10","2026-22942","初裁","聚四亚甲基醚二醇","3907290000 2932110000 3404915150"],
  ["A-570-228","2026-12-04","2026-24563","商务部终裁","镀锡及相关钢板产品",tin],
  ["C-570-229","2026-12-04","2026-24569","商务部终裁","镀锡及相关钢板产品",tin],
  ["A-570-230","2026-11-25","2026-23983","初裁","三羟甲基氨基甲烷","2922199690"],
  ["A-570-232","2026-12-03","2026-24455","初裁","固定式及便携式空气压缩机","8414801615 8414801625 8414801635 8414801685"],
  ["A-570-234","2026-11-06","2026-22710","初裁","橡胶促进剂 CBS","2934208000 3812101000 3812105000"],
  ["C-570-239","2026-11-30","2026-24180","初裁","部分胆碱盐","2923100000 2309901005 2309901015 2309901020 2309901030 2309901032 2309901035 2309901045 2309901050 2309909500 3824999397"],
  ["A-570-243","2026-11-09","2026-22763","立案","部分木制围栏部件","4404100040 4407190092 4421997020 4421997040"],
  ["A-570-247","2026-12-10","2026-25120","立案","部分购物车及其零件",carts],
  ["C-570-248","2026-12-10","2026-25121","立案","部分购物车及其零件",carts],
  ["A-570-249","2026-12-14","2026-25277","立案","部分塑料气球",balloons],
  ["C-570-250","2026-12-14","2026-25278","立案","部分塑料气球",balloons]
];
const reviewed = new Map(scopes.map(([id,date,number,stage,productZh,hts]) => [id,{
  id,date,number,stage,productZh,
  codes:hts.split(" ").filter(h=>!disputed.has(id+"/"+h)),
  unresolved:hts.split(" ").filter(h=>disputed.has(id+"/"+h)),
  url:"https://www.govinfo.gov/content/pkg/FR-"+date+"/html/"+number+".htm"
}]));

// Require the same ITA docket AND the same notice. A new notice needs review.
export function noticeFor(item) {
  const entry = reviewed.get(item?.case);
  if (!entry || item.noHts !== true || item.codes?.length || item.prefixes?.length) return null;
  const prefix = "https://www.federalregister.gov/documents/"+entry.date.replaceAll("-","/")+"/"+entry.number+"/";
  return typeof item.notice === 'string' && item.notice.startsWith(prefix) ? entry : null;
}

export function noticeMatches(digits, snapshot, seen) {
  if (!/^\d{10}$/.test(digits)) return [];
  const found = [];
  for (const item of snapshot?.withoutHts || []) {
    const source = noticeFor(item);
    if (!source || seen.has(item.case) || !source.codes.includes(digits)) continue;
    seen.add(item.case);
    const hts = digits.replace(/^(\d{4})(\d{2})(\d{4})$/, "$1.$2.$3");
    found.push({
      htsCode:hts, htsDigits:digits, matchedHts:hts, matchedHtsDigits:digits, matchLength:10,
      matchType:"notice", productZh:source.productZh, productEn:item.product,
      caseNumbers:[item.case], orderTypes:[item.case.startsWith("A")?"AD":"CVD"],
      notice:{date:source.date, stage:source.stage, url:source.url}, retained:Boolean(item.retained),
      reason:"公告列有该税号，可能包含其他产品。请核对书面范围、后续裁定及企业保证金率。估算未自动计入。"
    });
  }
  return found;
}
