// Reviewed against https://beta.trade.gov/adcvd?adcvdcase={case}#scope.
// A reference may identify an exclusion. Never turn a raw text hit into a case match.
// Require the reviewed normalized scope text AND the literal statistical number.
const reviewed = new Map([
  ["A-570-016","3612dc6c2945dc55e2b99e5acad929c4083942a9c0e919c8ab9d2a7e6bc809c7","4011902050 8708704530 8708704546 8708704548"],
  ["A-570-028","c62925bd6984837792525c29830639ff9d4e0b8b637b30b02b06280ffe3066f0","3827610000 3827630000 3827640000 3827650000 3827680000 3827690000"],
  ["A-570-029","4cb71a82feea8bc6cb6851aef43b9e9edc2d1f622e4e749a9ea7c9fd187af093","7209160040 7209160045 7209170040 7209170045"],
  ["A-570-038","5f95c8bd0e1de5eeecc5e03398cc3f447c207d89d2b8de87f27fc39727d2a87f","7019614030 7019614060 7019619030 7019619060 7019634030 7019634060 7019639030 7019639060 7019644030 7019644060 7019649030 7019649060 7019901100"],
  ["A-570-051","b3f5e7e1a8892855f1ff4353159d2e3e7aa76a02a22df6535bb5b30b2d442c55","9403910005 9403910010"],
  ["A-570-073","9d25f60c7d894ce11b9dd9798c59a0ce9a91f3b8671e4264e064dfa118599bc4","7606123091 7606123096 7606913095 7606916095 7606923035 7606926095"],
  ["A-570-131","d8a67f2edb4153c7b9dbe5a11fa39152544a20182372ab1aea9a641a9666d20f","8309900025"],
  ["A-570-164","1c6c315a53f05b9443a2fd826c54350dafd69395051929be0021ae50f12d03a2","4823700020"],
  ["A-570-170","6d8bd7b37c666a87d95b012c5955927348e4d2680462b4e1159e64a31a28b1a8","7612905000"],
  ["A-570-601","211f721e01e0c91eb259194816c58c830c1775414a3ff68a449a2a286c327dea","8708994100"],
  ["A-570-899","cac65505ab93658815f2686cb278225cad1be0977ce9b9cdaa98c16635288aef","3921190010 3921190090"],
  ["A-570-909","056e6a432f84aa5f91e84afa1517c473be403a31ee898b26d256fb57f6e5d1f6","7317001000"],
  ["C-570-011","6acb5a9b45be620dd0c6af8d5df51ed616b2b47cddfc3038aaaa6844cc804e4b","8501721000 8541420010 8541430010"],
  ["C-570-030","313392c9fa4dbd2e284ff1d0a12f134f8d0c774e79a5786fb8d47e396de9ccc1","7209160040 7209160045 7209170040 7209170045"],
  ["C-570-039","614ed3baf8df883dd62a2de8e27e53efc7733699cf94c3ea86e0402a93ec95b5","7019614030 7019614060 7019619030 7019619060 7019634030 7019634060 7019639030 7019639060 7019644030 7019644060 7019649030 7019649060 7019901100 7019905150"],
  ["C-570-165","1c6c315a53f05b9443a2fd826c54350dafd69395051929be0021ae50f12d03a2","4823700020"],
  ["C-570-171","6d8bd7b37c666a87d95b012c5955927348e4d2680462b4e1159e64a31a28b1a8","7612905000"]
].map(([id,digest,codes])=>[id,{digest,codes:codes.split(" ")}]));

const paper = "部分直接由纸浆模压或压制成型的纸盘列入本案排除条款。请核对生产工艺，其他案件须分别判断。";
const exclusions = new Map([
  ["A-570-164",paper], ["C-570-165",paper],
  ["A-570-909","本案书面范围排除图钉（thumb tacks）。请核对商品是否符合该描述。"]
]);

export function scopeEvidence(record, code) {
  const item = reviewed.get(record?.case);
  if (!item || !item.codes.includes(code) || item.digest !== record.scope?.digest) return null;
  if (!record.scope.references?.includes(code) && !record.codes?.includes(code)) return null;
  const caution = exclusions.get(record.case);
  return caution ? {type:"exclusion", reason:caution} :
    {type:"scope", reason:"ITA 书面范围提及该十位号。请核实商品描述、排除条款和后续裁定。"};
}

export function scopeAudit(records, active) {
  const rows = [];
  for (const record of records) {
    const known = reviewed.get(record.case);
    const candidates = new Set([...(record.scope?.references || []), ...(known?.codes || [])]);
    for (const code of candidates) {
      const evidence = scopeEvidence(record,code);
      const type = !active.has(code) ? "historical" : evidence?.type || "review";
      rows.push({id:record.case,code,type,retained:Boolean(record.retained)});
    }
  }
  return rows;
}
