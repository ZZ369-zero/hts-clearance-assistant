import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { getPreferredDescriptionZh } from "../public/description-helper.js";

// Store each classification level once. No taxes are calculated from this
// projection. Selecting a suggestion always reopens the original chapter.
export function productIndex(index, translations, release, htsFetchedAt) {
  const nodes = [], ids = new Map(), items = [], codes = new Set();
  function level(item) {
    const en = item.descriptionEn || item.description || "";
    const zh = translations.values?.[en] || item.descriptionZh || "";
    const key = en + "\n" + zh;
    if (!ids.has(key)) {
      ids.set(key,nodes.length);
      nodes.push([en,getPreferredDescriptionZh({...item,descriptionZh:zh}) || ""]);
    }
    return ids.get(key);
  }
  for (const row of index.value) {
    const code = row.htsno?.replaceAll(".","");
    if (!/^\d{10}$/.test(code) || +code.slice(0,2)<1 || +code.slice(0,2)>97 || row.status) continue;
    if (codes.has(code) || !Array.isArray(row.classificationPath)) throw Error("Invalid merchandise path "+code);
    codes.add(code);
    items.push([code,row.general || "",...row.classificationPath.map(level),level(row)]);
  }
  if (!release || !htsFetchedAt || !index.generatedAt || !items.length) throw Error("Incomplete product catalog");
  return {format:1,generatedAt:index.generatedAt,htsFetchedAt,release,nodes,items};
}

export function buildProductIndex() {
  const read = name=>JSON.parse(readFileSync(new URL("../public/data/"+name+".json",import.meta.url),"utf8"));
  const manifest = read("manifest"), rows = read("hts-search-index");
  if (rows.count!==manifest.counts.searchRows || rows.count!==rows.value.length ||
      rows.generatedAt!==read("chapter99").generatedAt)
    throw Error("Cannot mix editions in product search");
  return productIndex(rows,read("translations"),manifest.release.name,manifest.htsFetchedAt);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const index = buildProductIndex();
  writeFileSync(new URL("../public/data/product-index.json",import.meta.url),JSON.stringify(index)+"\n");
  console.log(index.release,index.items.length,"10-digit product codes",index.nodes.length,"unique labels");
}
