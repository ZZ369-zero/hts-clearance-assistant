"""Prepare local OPUS-MT candidates for review. Never write to public/data."""
import json
import re
from pathlib import Path

import ctranslate2
import sentencepiece


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public/data"
MODEL = Path.home() / ".local/share/argos-translate/packages/translate-en_zh-1_9"
OUT = ROOT / ".tools/description-drafts.jsonl"


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def main():
    values = read("translations.json")["values"]
    pending = {}
    for chapter, *_ in read("manifest.json")["chapters"]:
        for row in read(f"chapters/{chapter}.json")["value"]:
            source = row["description"].strip()
            if source and source not in values:
                pending.setdefault(source, row["htsno"] or chapter)
    OUT.parent.mkdir(exist_ok=True)
    if OUT.exists():
        for line in OUT.read_text(encoding="utf-8").splitlines():
            pending.pop(json.loads(line)["en"], None)
    tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(MODEL / "sentencepiece.model"))
    engine = ctranslate2.Translator(str(MODEL / "model"), device="cpu", compute_type="int8",
                                   inter_threads=2, intra_threads=2)
    items = sorted(pending, key=len)
    with OUT.open("a", encoding="utf-8") as output:
        for start in range(0, len(items), 96):
            batch = items[start:start+96]
            tokens = tokenizer.encode(batch, out_type=str)
            results = engine.translate_batch(tokens, beam_size=2, max_batch_size=512,
                                             batch_type="tokens", replace_unknowns=True,
                                             max_input_length=0, max_decoding_length=512)
            for en, result in zip(batch, results):
                zh = tokenizer.decode(result.hypotheses[0]).replace("▁", " ").strip()
                flags = []
                if not re.search(r"[\u3400-\u9fff]", zh) or re.search(r"[A-Za-z]{3,}", zh):
                    flags.append("文字")
                if re.findall(r"\d+", en) != re.findall(r"\d+", zh):
                    flags.append("数字")
                if re.search(r"(.{2,12})\1{2,}", zh) or len(zh) > len(en) * 2 or len(zh) < len(en) * .15:
                    flags.append("长度或重复")
                row = dict(hts=pending[en], en=en, draft=zh, flags=flags)
                print(json.dumps(row, ensure_ascii=False), file=output)
            output.flush()
            print(min(start+len(batch), len(items)), "/", len(items), flush=True)


if __name__ == "__main__":
    main()
