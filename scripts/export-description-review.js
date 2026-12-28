import { mkdir, readFile, writeFile } from "node:fs/promises";
import { buildClassificationCandidates } from "../public/description-helper.js";

const data = new URL("../public/data/", import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, data), "utf8"));
const manifest = await read("manifest.json");
const cache = await read("translations.json");
const pending = new Map();

for (const [chapter] of manifest.chapters) {
  const { value } = await read(`chapters/${chapter}.json`);
  for (const { row } of buildClassificationCandidates(value)) {
    const en = row.description?.trim();
    if (!en || (cache.values[en] && cache.methods[en] !== "local-glossary")) continue;
    const attempts = Number(cache.attempts?.[en] || 0);
    if (!pending.has(en)) {
      pending.set(en, {
        en, zh: cache.values[en] || "", attempts,
        reason: cache.failureReasons?.[en] || (attempts ? "历史原因未记录" : "尚未尝试"),
        rows: 0, examples: []
      });
    }
    const item = pending.get(en);
    item.rows++;
    if (item.examples.length < 3) {
      item.examples.push({
        chapter, hts: row.htsno || "", parent: row.classificationPath.at(-1)?.description || ""
      });
    }
  }
}

const items = [...pending.values()].sort((a, b) =>
  Number(b.attempts >= 3) - Number(a.attempts >= 3)
  || Number(Boolean(a.zh)) - Number(Boolean(b.zh))
  || b.rows - a.rows || b.attempts - a.attempts);
const missing = items.filter(item => !item.zh).length;
const summary = {
  release: manifest.release?.name, generatedAt: manifest.generatedAt,
  missing, drafts: items.length - missing, repeated: items.filter(item => item.attempts >= 3).length
};
const out = new URL("../.tools/", import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL("description-review.json", out), JSON.stringify({ ...summary, items }, null, 2));
console.log(summary);
