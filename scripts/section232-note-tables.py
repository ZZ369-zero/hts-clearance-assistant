"""Cross-check only selected Chapter 99 statistical tables. Never derive a duty."""
import argparse
import io
import json
import re
from functools import lru_cache
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from pypdf import PdfReader

URL = "https://hts.usitc.gov/reststop/file?release=currentRelease&filename=Chapter%2099"
CODE = re.compile(r"\d{4}(?:\.\d{2}(?:\.\d{2}(?:\d{2})?)?)?")
HEADER = re.compile(r"^Harmonized Tariff Schedule of the United States(?: Revision ([0-9]+))? \(([0-9]{4})\)$")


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
            raise ValueError(f"Short table in {key} ({len(values)} entries)")
        tables[key] = values

    metal = locate(236, "16. (a) Except as provided", "9903.82.02")
    aluminum = locate(metal+2, "(vi) Derivative aluminum articles:", "(v) Articles of copper:")
    end = locate(aluminum+3, "(ix) Derivative aluminum articles:", "(xi) Derivative steel articles:")
    if not metal <= aluminum <= end <= metal+10:
        raise ValueError("Unexpected note 16 pagination")
    # The material and the subdivision are both significant. Stop at (d)
    # before parsing the country-specific conditions as a list of HTS codes.
    metals = [
        ("i", "Articles of aluminum", 8),
        ("ii", "Derivative aluminum articles", 14),
        ("iii", "Articles of steel", 35),
        ("iv", "Derivative steel articles", 110),
        ("v", "Articles of copper", 60),
        ("vi", "Derivative aluminum articles", 50),
        ("vii", "Derivative steel articles", 160),
        ("viii", "Articles of copper", 4),
        ("ix", "Derivative aluminum articles", 15),
        ("x", "Derivative steel articles", 55),
        ("xi", "Derivative steel articles", 20),
    ]
    starts = [f"({n}) {label}:" for n, label, _ in metals] + ["(d) Headings 9903.82.04"]
    for i, (n, _, minimum) in enumerate(metals):
        extract(f"16(c)({n})", starts[i], starts[i+1], metal, end, minimum)
    cars = locate(521, "(g) Subject to a manufacturer", "9903.94.05")
    trucks = locate(536, "(i) Subject to a manufacturer", "9903.74.08")
    extract("33(g)", "(g) Subject to a manufacturer", "(h) Heading 9903.94.06", cars, cars, 90)
    extract("38(i)", "(i) Subject to a manufacturer", "(j) Heading 9903.74.09", trucks, trucks, 90)
    return {"release": rev[2] + ("HTSRev" + rev[1] if rev[1] else "HTSBasic"), "url": URL, "tables": tables}


def download(release):
    if release and not re.fullmatch(r"[0-9]{4}HTS(?:Basic|Rev[0-9]+)", release):
        raise ValueError("Unrecognized HTS release")
    # A moving alias may time out or advance between the index and the PDF.
    pinned = URL.replace("currentRelease", release) if release else URL
    for url in dict.fromkeys((pinned, URL)):
        try:
            with urlopen(url, timeout=45) as response:
                return response.read(40_000_001), url
        except (URLError, TimeoutError):
            if url == URL:
                raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pdf", type=Path, help="Replay a saved USITC Chapter 99 PDF offline")
    parser.add_argument("--release", help="Match the verified HTS index edition")
    args = parser.parse_args()
    if args.pdf:
        data, url = args.pdf.read_bytes(), URL
    else:
        data, url = download(args.release)
    if not data.startswith(b"%PDF") or len(data) > 40_000_000:
        raise ValueError("Invalid Chapter 99 PDF response")
    result = parse(PdfReader(io.BytesIO(data)))
    if args.release and result["release"] != args.release:
        raise ValueError("Chapter 99 PDF does not match the HTS index edition")
    print(json.dumps({**result, "url": url}))
