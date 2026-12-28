"""Collect ITA HTS candidates. Never convert listed HTS numbers to duty rates."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
import json
import re
import sys
import time

DATA = Path(__file__).resolve().parents[1] / "public" / "data"
ITA = "https://beta.trade.gov/adcvd?adcvdcase="
FR = "https://www.federalregister.gov/api/v1/documents.json?"
CASE = re.compile(r"[AC]-570-\d{3}")


def fetch(url):
    req = Request(url, headers={"User-Agent": "HTS-Clearance-Assistant/1.0"})
    with urlopen(req, timeout=12) as response:
        return response.read().decode("utf-8")


def parse_case(case, html):
    headers = [unescape(h).strip() for h in re.findall(r"<h[35]>([^<]+)", html)]
    if len(headers) < 3 or headers[:2] != ["Case #" + case, "China"]:
        raise ValueError("case or country not verified")
    cells = re.findall(r'class="hts-item">([^<]+)', html)
    codes = sorted({re.sub(r"\D", "", number) for number in cells
                    if re.fullmatch(r"\s*\d{4}\.\d{2}\.\d{2}\.?\d{2}\s*", number)})
    if not codes:
        raise ValueError("no ten-digit numbers in HTS table")
    return {"case": case, "product": headers[2], "codes": codes, "url": ITA + case,
            "checkedAt": datetime.now(timezone.utc).isoformat(), "unparsed": len(cells) - len(codes)}


def collect(case):
    time.sleep(0.35)
    try:
        return parse_case(case, fetch(ITA + case))
    except Exception as exc:
        return {"case": case, "error": type(exc).__name__}


def main():
    oldfile = DATA / "ita-cases.json"
    old = json.loads(oldfile.read_text(encoding="utf8")) if oldfile.exists() else {}
    cases = {item["case"]: item for item in old.get("cases", [])}
    entries = json.loads((DATA / "adcvd.json").read_text(encoding="utf8"))["entries"]
    seed = {n for entry in entries for n in entry["caseNumbers"] if CASE.fullmatch(n)}
    params = {"conditions[agencies][]": "international-trade-administration",
              "conditions[term]": "China duty order", "per_page": 100, "order": "newest",
              "fields[]": ["docket_ids", "html_url", "title", "publication_date"]}
    notices = {}
    discovery_error = False
    try:
        for doc in json.loads(fetch(FR + urlencode(params, doseq=True)))["results"]:
            for docket in doc.get("docket_ids") or []:
                for code in CASE.findall(docket):
                    notices.setdefault(code, doc["html_url"])
    except Exception:
        discovery_error = True
    previous = {code for code in old.get("attempts", {}) if CASE.fullmatch(code)}
    candidates = seed | set(notices) | set(cases) | previous
    queue = sorted(candidates, key=lambda code: (cases.get(code, {}).get("checkedAt", ""), code))
    # Rotate on scheduled exports. A failed lookup must not starve later cases.
    if "--initial" not in sys.argv:
        queue = sorted(queue, key=lambda code: (old.get("attempts", {}).get(code, ""), code))[:32]
    attempts = old.get("attempts", {})
    failed = {}
    started = datetime.now(timezone.utc).isoformat()
    with ThreadPoolExecutor(max_workers=2) as pool:
        for record in pool.map(collect, queue):
            code = record["case"]
            attempts[code] = started
            if "error" in record:
                failed[code] = record["error"]
                if code in cases:
                    cases[code]["retained"] = True
            else:
                notice = notices.get(code) or cases.get(code, {}).get("notice")
                if notice:
                    record["notice"] = notice
                cases[code] = record
    snapshot = {"checkedAt": started, "source": ITA, "discoveryError": discovery_error,
                "baseCount": len(seed), "candidateCount": len(candidates), "attempts": attempts,
                "attempted": len(queue), "failed": failed, "cases": [cases[k] for k in sorted(cases)]}
    if not cases:
        raise RuntimeError("no verified ITA case pages")
    print(json.dumps(snapshot, ensure_ascii=False))


if __name__ == "__main__":
    main()
