// Advisory text only for existing case hits. Check the actual ITA scope
// version before showing product conditions. No rates or matching rules here.
const pet = "53f06643783de3cc0d4f48541d9e79c906f05b2ef01a8edc0e85247d5060e11d";
const pins = {
  "A-570-024":[pet,"2022-04-13","2022-07863"],
  "C-570-025":[pet,"2022-04-11","2022-07721"],
  "A-570-900":["e96bada103a1ae53e668d9b9b8b52fdca7180120162a7f1d62e8cffa44b0aaff","2026-11-16","2026-23253"],
  "A-570-882":["c04a182f481ba94af03a1505a1b220958c6b1ecb0dae24ac78ebf91c40756aae","2025-06-04","2025-10149"],
  "A-570-862":["4d07e4f020fa4f7eab45a4eb483beca49bf08e237b537d1e89ebe94b8b89f39d","2023-10-31","2023-23963"]
};
const petCodes = new Set(["3907610010","3907610050","3907690010","3907690050"]);
const sawCodes = new Set(["8202390010","8202390040","8202390070","6804210010","6804210020","6804210030","6804210090"]);

export function caseGuidance(id, digits, snapshot) {
  if (!Object.hasOwn(pins,id)) return null;
  const [digest,date,notice] = pins[id];
  const isPet = digest === pet;
  if (!(isPet ? petCodes.has(digits) : id==="A-570-900" ? sawCodes.has(digits) :
        id==="A-570-882" ? digits==="2818102090" : digits==="2704000011")) return null;
  const rows = (snapshot?.cases || []).filter(r=>r.case===id);
  const record = rows[0];
  if (rows.length!==1 || record.retained || snapshot.failed?.[id] || snapshot.discoveryError ||
      snapshot.withoutHts?.some(r=>r.case===id) ||
      record.scope?.digest!==digest || !record.checkedAt || !Array.isArray(record.codes))
    return {status:"原文待核",text:"案件原文变更或本次未能核实，暂停引用具体商品条件。请查商务部最新书面范围。"};
  const exact = record.codes.includes(digits);
  const guide = {date, checkedAt:record.checkedAt, url:"https://www.govinfo.gov/content/pkg/FR-"+date+"/html/"+notice+".htm",
    status:exact ? "ITA 十位列名，范围待核" : "历史线索，范围待核"};
  if (isPet) {
    guide.report="https://www.usitc.gov/publications/701_731/pub5298.pdf#page=93";
    const disputed = digits.startsWith("390769");
    if (disputed) guide.status="列名有差异，待核";
    guide.text=(exact ? "" : "ITA 未逐号列名，旧号别名仅供核对。")+
      (disputed ? "USITC 报告正文为 3907.69.0050，脚注 18 为 3907.69.0010。请查产品测试报告。":"")+
      "核对 PET 树脂特性黏度 0.70 至 0.88 dL/g（含两端）。原生与再生料混合时，另核原生料重量占比是否至少 50%。添加剂本身不排除适用。";
  } else if (id==="A-570-900") {
    guide.text=(exact ? "" : "仅有历史或前缀线索，ITA 未列该十位号。")+
      "核对金刚石圆锯片、基体或刀头。排除条件包括无刀头且以树脂或电镀直接固定金刚石、锯片或基体厚度低于 0.025 英寸或高于 1.1 英寸等。另核切削刃、基体硬度及金刚石目数。";
  } else if (id==="A-570-882") {
    guide.text="核对经研磨、粉碎或精制的棕刚玉。粒径超过 3/8 英寸的颗粒占整批重量至少 50% 的粗制人造刚玉另有排除规定。";
  } else {
    guide.text="核对铸造焦的最大直径和筛分结果。最大直径须大于 100 mm，且至少 50% 留在 100 mm 筛上。";
  }
  return guide;
}
