"""Collect ITA HTS candidates. Never convert listed HTS numbers to duty rates."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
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
CASE = re.compile(r"\b[AC]-570-\d{3}\b")


def fetch(url):
    req = Request(url, headers={"User-Agent": "HTS-Clearance-Assistant/1.0"})
    with urlopen(req, timeout=12) as response:
        return response.read().decode("utf-8")


def discover(start, end, load=fetch):
    """Read all pages for a bounded window, or keep the previous discovery on error."""
    params = {"conditions[agencies][]": "international-trade-administration",
              "conditions[term]": "China", "per_page": 1000, "order": "newest",
              "conditions[publication_date][gte]": start.isoformat(),
              "conditions[publication_date][lte]": end.isoformat(),
              "fields[]": ["docket_ids", "html_url", "title", "publication_date"]}
    notices, seen, multiple = {}, set(), set()
    count = None
    for page in range(1, 11):
        query = urlencode({**params, "page": page}, doseq=True)
        result = json.loads(load(FR + query))
        if count is None:
            count = result["count"]
        if not isinstance(count, int) or count <= 0 or result["count"] != count or not result["results"]:
            raise ValueError("incomplete Federal Register response")
        for doc in result["results"]:
            day = date.fromisoformat(doc["publication_date"])
            url = doc["html_url"]
            prefix = "https://www.federalregister.gov/documents/" + day.strftime("%Y/%m/%d") + "/"
            if (not start <= day <= end or not url.startswith(prefix) or url in seen or
                    not isinstance(doc["docket_ids"], list)):
                raise ValueError("inconsistent Federal Register document")
            seen.add(url)
            for docket in doc["docket_ids"]:
                for code in CASE.findall(docket):
                    previous = notices.get(code, "")
                    if previous and url != previous and previous.startswith(prefix):
                        multiple.add(code)
                    elif url > previous and not previous.startswith(prefix):
                        multiple.discard(code)
                    notices[code] = max(previous, url)
        if page == result["total_pages"]:
            break
    if len(seen) != count or not notices:
        raise ValueError("incomplete Federal Register pagination")
    return notices, {"from": start.isoformat(), "through": end.isoformat(),
                     "documents": count, "dockets": len(notices), "multipleLatest": sorted(multiple)}


def scope_references(html):
    # Keep written-scope mentions separate. Even an exclusion can name an HTS.
    block = re.search(r'id="scope">\s*<h2[^>]*>\s*Scope of the Order\s*</h2>(.*?)id="completed"', html, re.S)
    if not block:
        raise ValueError("unrecognized ITA scope section")
    content = re.search(r'<div class="demo3 scope-text">(.*?)</div>', block[1], re.S)
    if not content:
        if "No data is available to display." in block[1]:
            return None
        raise ValueError("unrecognized ITA scope text")
    text = " ".join(unescape(re.sub(r"<[^>]+>", " ", content[1])).split())
    if len(text) < 40:
        raise ValueError("truncated ITA scope")
    numbers = re.findall(r"\b\d{4}\.\d{2}\.\d{2}\.?\d{2}\b", text)
    return {"digest": sha256(text.encode("utf8")).hexdigest(),
            "references": sorted({v.replace(".", "") for v in numbers})}


def parse_case(case, html):
    headers = [unescape(h).strip() for h in re.findall(r"<h[35]>([^<]+)", html)]
    if len(headers) < 3 or headers[:2] != ["Case #" + case, "China"]:
        raise ValueError("case or country not verified")
    cells = re.findall(r'class="hts-item">([^<]+)', html)
    numbers, skipped = [], []
    for cell in cells:
        value = unescape(cell).strip()
        if re.fullmatch(r"\d{4}\.\d{2}\.\d{2}(?:\.?\d{2})?", value):
            numbers.append(value.replace(".", ""))
        else:
            # Keep six-digit references and malformed values for review only.
            skipped.append(value[:64])
    record = {"case": case, "product": headers[2], "url": ITA + case,
              "checkedAt": datetime.now(timezone.utc).isoformat(),
              "codes": sorted({n for n in numbers if len(n) == 10}),
              "prefixes": sorted({n for n in numbers if len(n) == 8}),
              "unparsed": len(skipped)}
    scope = scope_references(html)
    if scope:
        scope["references"] = sorted(set(scope["references"]) - set(record["codes"]))
        record["scope"] = scope
    if skipped:
        record["unparsedNumbers"] = skipped
    if not numbers:
        if cells or not re.search(r'HTS Numbers</h2>.{0,600}?No data is available to display\.', html, re.S):
            raise ValueError("unrecognized ITA HTS table")
        record["noHts"] = True
    return record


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
    pending = {r["case"]: r for r in old.get("withoutHts", [])}
    entries = json.loads((DATA / "adcvd.json").read_text(encoding="utf8"))["entries"]
    seed = {n for entry in entries for n in entry["caseNumbers"] if CASE.fullmatch(n)}
    end = datetime.now(timezone.utc).date()
    start = max(date(2026, 1, 1), end - timedelta(days=364))
    discovery_error = False
    try:
        notices, discovery = discover(start, end)
    except Exception as exc:
        print("Federal Register unavailable:", str(exc)[:150], file=sys.stderr)
        notices, discovery, discovery_error = {}, old.get("discovery"), True
    previous = {code for code in old.get("attempts", {}) if CASE.fullmatch(code)}
    # Invalidate previously reviewed references on discovery, even between page rotations.
    for records in (pending, cases):
        for code in records.keys() & notices.keys():
            records[code]["notice"] = max(records[code].get("notice", ""), notices[code])
    candidates = seed | set(notices) | set(cases) | set(pending) | previous
    queue = sorted(candidates)
    # Rotate on scheduled exports. A failed lookup must not starve later cases.
    attempts = old.get("attempts", {})
    if "--initial" not in sys.argv:
        queue = sorted(queue, key=lambda code: (code in attempts, attempts.get(code, ""), code))[:32]
    failed = {}
    started = datetime.now(timezone.utc).isoformat()
    with ThreadPoolExecutor(max_workers=2) as pool:
        for record in pool.map(collect, queue):
            code = record["case"]
            attempts[code] = started
            if "error" in record:
                failed[code] = record["error"]
                if code in pending:
                    pending[code]["retained"] = True
                if code in cases:
                    cases[code]["retained"] = True
            else:
                notice = cases.get(code, {}).get("notice") or pending.get(code, {}).get("notice") or notices.get(code)
                if notice:
                    record["notice"] = notice
                if record.get("noHts"):
                    pending[code] = record
                    cases.pop(code, None)
                else:
                    pending.pop(code, None)
                    cases[code] = record
    snapshot = {"checkedAt": started, "source": ITA, "discoveryError": discovery_error,
                "discovery": discovery, "baseCount": len(seed), "candidateCount": len(candidates), "attempts": attempts,
                "withoutHts": [pending[k] for k in sorted(pending)],
                "attempted": len(queue), "failed": failed, "cases": [cases[k] for k in sorted(cases)]}
    if not cases:
        raise RuntimeError("no verified ITA case pages")
    print(json.dumps(snapshot, ensure_ascii=False))


if __name__ == "__main__":
    main()
