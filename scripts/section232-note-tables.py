"""Cross-check only selected Chapter 99 statistical tables. Never derive a duty."""
import argparse
import io
import json
import re
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen

from pypdf import PdfReader

URL = "https://hts.usitc.gov/reststop/file?release=currentRelease&filename=Chapter%2099"
CODE = re.compile(r"\d{4}(?:\.\d{2}(?:\.\d{2}(?:\d{2})?)?)?")
HEADER = re.compile(r"^Harmonized Tariff Schedule of the United States Revision (\d+) \((\d{4})\)$")


def parse(pdf):
    @lru_cache(maxsize=None)
    def lines(page):
        text = pdf.pages[page - 1].extract_text(extraction_mode="layout", layout_mode_space_vertically=False)
        return [" ".join(line.split()) for line in text.splitlines() if line.strip()]

    header = lines(238)[0]
    rev = HEADER.fullmatch(header)
    if not rev:
        raise ValueError("Unrecognized edition of Chapter 99")

    @lru_cache(maxsize=None)
    def body(page):
        block = lines(page)
        if not block or block[0] != header or "U.S. Notes (con.)" not in block:
            raise ValueError("Inconsistent page heading on page " + str(page))
        return block[block.index("U.S. Notes (con.)")+1:]

    def locate(near, marker, check):
        # Page numbers are search hints only. Require the actual note headings.
        for step in range(13):
            for page in ([near] if step == 0 else [near+step, near-step]):
                try:
                    text = "\n".join(body(page))
                except ValueError:
                    continue
                if any(s.startswith(marker) for s in text.splitlines()) and check in text:
                    return page
        raise ValueError("Cannot locate " + marker)

    tables = {}

    def extract(key, start, stop, first, last, minimum):
        span = [(n, t) for n in range(first, last+1) for t in body(n)]
        a = next(i for i, (_, line) in enumerate(span) if line.startswith(start))
        b = next(i for i, (_, line) in enumerate(span) if i > a and line.startswith(stop))
        if key in ("33(g)", "38(i)"):
            a = next(i for i in range(a, b) if span[i][1].endswith("enumerated in this subdivision:"))
        values = []
        for number, line in span[a+1:b]:
            tokens = line.split()
            if not all(CODE.fullmatch(t) for t in tokens):
                if values or any(CODE.fullmatch(t) for t in tokens):
                    raise ValueError("Unexpected table layout in " + key)
                continue
            values.extend([token, number] for token in tokens)
        if len(values) < minimum:
            raise ValueError("Short table in " + key)
        tables[key] = values

    metal = locate(236, "16. (a) Except as provided", "9903.82.02")
    aluminum = locate(metal+2, "(vi) Derivative aluminum articles:", "(v) Articles of copper:")
    end = locate(aluminum+3, "(ix) Derivative aluminum articles:", "(xi) Derivative steel articles:")
    if not metal <= aluminum <= end <= metal+10:
        raise ValueError("Unexpected note 16 pagination")
    extract("16(c)(vi)", "(vi) Derivative aluminum articles:", "(vii) Derivative steel articles:", aluminum, end, 50)
    extract("16(c)(vii)", "(vii) Derivative steel articles:", "(viii) Articles of copper:", aluminum, end, 160)
    extract("16(c)(ix)", "(ix) Derivative aluminum articles:", "(x) Derivative steel articles:", end, end, 15)
    extract("16(c)(x)", "(x) Derivative steel articles:", "(xi) Derivative steel articles:", end, end, 55)
    cars = locate(521, "(g) Subject to a manufacturer", "9903.94.05")
    trucks = locate(536, "(i) Subject to a manufacturer", "9903.74.08")
    extract("33(g)", "(g) Subject to a manufacturer", "(h) Heading 9903.94.06", cars, cars, 90)
    extract("38(i)", "(i) Subject to a manufacturer", "(j) Heading 9903.74.09", trucks, trucks, 90)
    return {"release": rev[2] + "HTSRev" + rev[1], "url": URL, "tables": tables}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", type=Path, help="Replay a saved USITC Chapter 99 PDF offline")
    path = parser.parse_args().pdf
    if path:
        data = path.read_bytes()
    else:
        with urlopen(URL, timeout=35) as response:
            data = response.read(40_000_001)
    if not data.startswith(b"%PDF") or len(data) > 40_000_000:
        raise ValueError("Invalid Chapter 99 PDF response")
    print(json.dumps(parse(PdfReader(io.BytesIO(data)))))
