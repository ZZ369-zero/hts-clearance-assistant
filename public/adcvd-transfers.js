// Historical ten-digit navigation only. Never use these rows as aliases in
// case matching, Section 232, agency flags, scope decisions or deposit rates.
const base = "https://www.usitc.gov/";
const committee = name => base+"tariff_affairs/documents/"+name+".pdf";
const alloy = committee("spring_2019_484f_meeting_minutes");
const aluminum = base+"publications/701_731/pub5375.pdf";
const july21 = committee("484f_changes_for_july_1_2021");
const jan23 = committee("484_f_changes_for_january_1_2023");
const july24 = committee("484_f_list_of_changes_for_july_1_2024");
const july25 = committee("484%28f%29_committee_changes_for_july_1_2025-final");
const feb26 = committee("list_of_committee_changes_for_january_1_2026");
const july26 = committee("list_of_committee_changes_for_july_1_2026_final");
const concordance = base+"publications/other/pub5171.pdf";
const enacted = base+"publications/tariff_affairs/pub5240.pdf";

export const caseHistory = [];
function record(previous, current, labels, effective, source, page, references = [], caution = "") {
  const codes = current.split(" ");
  caseHistory.push({previous,current:codes,labels,effective,page,url:source+"#page="+page,references,caution});
}

// The branch labels follow the current HTS. Split dates and the application
// of an AD/CVD order are independent. Never turn a route into a duty rule.
const jan27 = committee("list_of_committee_changes_for_january_1_2027");
record("7306505050","7306505055 7306505065",["外径小于 63.5 毫米","外径 63.5 至 114.3 毫米（含两端）"],"2027-01-01",jan27,21);
record("7306505070","7306505075",["外径大于 114.3 毫米"],"2027-01-01",jan27,21);
record("9506910010","9506910012 9506910015",["健身自行车整机（含未组装）","健身自行车零件及附件"],"2027-01-01",jan27,36);
record("9506910020","9506910022 9506910025",["划船机整机（含未组装）","划船机零件及附件"],"2027-01-01",jan27,36);
record("9506910030","9506910035 9506910045 9506910050 9506910060 9506910070",
  ["跑步机整机（含未组装）","椭圆机整机（含未组装）","其他健身器械整机（含未组装）",
    "跑步机或椭圆机的零件及附件","其他未另列名的零件及附件"],"2027-01-01",jan27,36);
const changes = base+"publications/docs/tata/hts/bychapter/";
const change15 = changes+"1500chgs.pdf";
record("8202390000","8202390010 8202390040 8202390070",
  ["有金刚石工作部件","金刚石锯片基体","该分支下的其他商品"],
  "2011-01-01",changes+"1100chgs.pdf",4,
  [["8202390080 于 2015-01-01 拆为 0040 和 0070",change15+"#page=3"]]);
record("6804210000","6804210010 6804210020 6804210030 6804210090",
  ["金刚石与金属粘结的圆锯片刀头","与圆钢板相连的连续环形金刚石刀头制品",
    "与圆钢板相连的多段金刚石刀头制品，无切削部件","该分支下的其他商品"],
  "2015-01-01",change15,2,[["6804210080 于 2019-07-01 再拆分",committee("spring_2019_484f_meeting_minutes")+"#page=2"]]);
record("2818102000","2818102010 2818102090",
  ["白色、粉红色或红宝石色，氧化铝重量占比大于 97.5%","该分支下的其他商品"],
  "2005 年",base+"publications/701_731/pub5645.pdf",37);
record("3907600030","3907610010 3907610050 3907690010 3907690050",
  ["黏度数 78 至 88 mL/g（含两端）","黏度数高于 88 mL/g",
    "黏度数 70 至不足 78 mL/g","黏度数不足 70 mL/g"],
  "2017 年",base+"publications/701_731/pub5298.pdf",93,
  [["2019-01-01 两个子目再拆分",committee("fall_2018_484_f_meeting_minutes_summary")+"#page=5"]],
  "USITC 报告第 93 页正文写 3907.69.0050，脚注 18 写 3907.69.0010。下列为归类分支，不能据此认定案件适用。");

const sizes = ["少于 33","33–45","46–55","56–66","67–88","89–110","111–132","133–154","超过 154"];
for (const [i, [old, farmed, other]] of [
  ["03","04","17"],["06","05","19"],["09","07","20"],["12","08","22"],["15","10","23"],
  ["18","11","25"],["21","13","26"],["24","14","28"],["27","16","29"],["40","41","42"]
].entries()) {
  const size = i===9 ? "去壳虾" : "带壳虾，按去头重量每千克 "+sizes[i]+" 只";
  record("03061700"+old,"03061700"+farmed+" 03061700"+other,["养殖 · "+size,"非养殖 · "+size],
    "2021-07-01",july21,i<5 ? 2 : 3);
}
for (const [old, codes] of [["7208270030","7208270040 7208270045"],["7208390015","7208390020 7208390025"]])
  record(old,codes,["第 72 章统计注 4 所述先进或超高强度钢","该分支下的其他高强度钢"],"2021-07-01",july21,19);

for (const [old, codes] of [["7604210000","7604210010 7604210090"],["7604291000","7604291010 7604291090"]])
  record(old,codes,["第 76 章统计注 7 所述可热处理工业合金","该分支下的其他合金"],"2020-01-01",aluminum,48);
for (const [old, codes, page] of [
  ["7604293010","7604293030 7604293060 7604293090",7],
  ["7604293050","7604293030 7604293060 7604293090",7],
  ["7604295030","7604295020 7604295050 7604295090",8],
  ["7604295060","7604295020 7604295050 7604295090",8]
]) record(old,codes,["第 76 章统计注 6 所述高强度可热处理合金","统计注 7 所述可热处理工业合金","其他合金"],
  "2019-07-01",alloy,page,[["合金系列和成分需另核",aluminum+"#page=48"]]);

for (const [old, codes, label] of [
  ["7306305025","7306305026 7306305027","镀锌、随附管接头"],
  ["7306305032","7306305031 7306305033","镀锌、其他"],
  ["7306305040","7306305041 7306305043","其他、随附管接头"],
  ["7306305055","7306305056 7306305057","其他管材、其他"]
]) record(old,codes,[label+" · 外径 ≤ 50.8 mm",label+" · 外径 > 50.8 且 ≤ 114.3 mm"],"2024-07-01",july24,6);
record("7306301000","7306301010 7306301090",
  ["内壁涂有或衬有非电绝缘材料，适合作电线导管","该分支下的其他管材"],"2026-02-01",feb26,48);
record("8541900000","8541900010 8541900080",["8541.43.00 光伏组件或面板用框架","该分支下的其他零件"],"2026-02-01",feb26,63);

const racks = ["9403.20.0082 钢制货架用零件","该分支下的其他金属零件"];
record("9403999041","9403999040 9403999045",racks,"2023-01-01",jan23,32);

// Pub. 5171 is a proposed concordance, not an enactment. Only include paths
// checked against Pub. 5240 and the 2021 Rev 12 and 2022 Basic USITC archives.
// The 2022 Basic archive disagrees on 9403.90.1085, so leave it unresolved.
function hs22(previous, current, labels, page, enactedPage, steps = [], caution = "") {
  record(previous,current,labels,"2022-01-27",concordance,page,[
    ["实施文本",enacted+"#page="+enactedPage],...steps
  ],caution);
}
hs22("8517700000","8517710000 8517790000",["天线、天线反射器及其适用零件","该分支下的其他零件"],293,140);
hs22("8803300060","8807300060",["该分支下的其他飞机、直升机或无人机零件"],301,156);
hs22("8708295060","8708295150 8708295190",["货车货箱盖","其他车身零件"],297,154,
  [["8708295160 于 2026-07-01 再拆分",july26+"#page=69"]]);

const children = ["幼儿床、婴儿床、睡篮或摇篮用","儿童围栏等用","该分支下的其他零件"];
for (const [old, current, label, page] of [
  ["1040","991040","机动车用家具的金属零件",303],["1050","991050","机动车用家具的已裁成形纺织零件",303],
  ["2540","992040","藤制零件",303],["2580","992080","该分支下的其他编结材料零件",303],
  ["8010","999010",children[0],304],["8015","999015",children[1],304],
  ["8020","999020","焊接金属丝架",304],["8051","999051","已裁成形的棉制零件",304],
  ["8061","999061",children[2],304]
]) hs22("940390"+old,"9403"+current,[label],page,166);
for (const [before, after, material, page, last] of [
  ["40","9930","增强或层压塑料",303,"60"],["50","9940","其他橡胶或塑料",303,"80"],
  ["60","9950","棉以外的纺织材料",304,"80"],["70","9100","木制",304,"80"]
]) {
  for (const [i,suffix] of ["05","10",last].entries()) {
    hs22("940390"+before+suffix,"9403"+after+["05","10","80"][i],[material+" · "+children[i]],page,166);
  }
}
hs22("9403908041","9403999040 9403999045",racks,304,166,
  [["9403999041 于 2023-01-01 再拆分",jan23+"#page=32"]]);

// The discontinuation line on p.66 repeats the predecessor. Both creation
// lines and the current HTS identify 9040 and 9085. Flag the discrepancy
// even if the entire set of case numbers is listed later.
const seats = ["符合第 94 章统计注 2 的折叠沙发床座面组件","飞机座椅零件","该分支下的其他座椅零件"];
const seatCodes = "9401999030 9401999040 9401999085";
const seatNote = "2026 年表的停用行重复旧号，按两条新增行和现行税表列候选，仍需复核。";
const seatSplit = ["9401999070 于 2026-02-01 再拆分",feb26+"#page=66"];
record("9401999081",seatCodes,seats,"2025-07-01",july25,24,[seatSplit],seatNote);
hs22("9401905081",seatCodes,seats,303,166,[["9401999081 于 2025-07-01 再拆分",july25+"#page=24"],seatSplit],seatNote);

// Do not offer an unverified route when the enacted edition and proposed
// statistical suffix do not agree. This is a review lead, never a lookup key.
export const disputedTransfer = {
  previous:"9403901085", url:concordance+"#page=303",
  archive:base+"sites/default/files/tata/hts/hts_2022_basic_csv.csv",
  note:"2022 年建议对照表列有 9403991085，但当年基础版相应尾号为 80。尚未核清后续修订，暂不推荐新号。"
};
