"""Read the dated White House Annex II table, keeping partial coverage separate."""
import json
import re
from io import BytesIO
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from pypdf import PdfReader

URL = "https://www.whitehouse.gov/wp-content/uploads/2026/02/2026Section122.prc_.ANNEX2_.FINAL_.pdf"


def parse_annex(pdf):
    doc = PdfReader(BytesIO(pdf))
    rows = {}
    # Only the left column is a tariff number. Descriptions often cite other headings.
    for page, entry in enumerate(doc.pages, 1):
        text = entry.extract_text(extraction_mode="layout")
        if page == 1 and ("ANNEX II" not in text or "Scope Limitations" not in text):
            raise ValueError("unexpected Annex II document")
        for line in text.splitlines():
            match = re.match(r"^ {0,6}(\d{4}\.\d{2}\.\d{2}(?:\d{2})?)(?=\s|$)", line)
            if not match:
                continue
            digits = match[1].replace(".", "")
            limit = re.search(r"\s+(Ex|Aircraft)\s*$", line)
            if digits in rows:
                raise ValueError("duplicate HTS row: " + digits)
            rows[digits] = {"page": page, "condition": limit[1] if limit else ""}
    if len(rows) < 1500 or "8505110070" not in rows or "84713001" not in rows:
        raise ValueError("incomplete Annex II")
    if rows.get("08059001", {}).get("condition") != "Ex" or rows.get("98180007", {}).get("condition") != "Aircraft":
        raise ValueError("scope column missing")
    return {"url": URL, "checkedAt": datetime.now(timezone.utc).isoformat(),
            "pages": len(doc.pages), "rows": rows}


if __name__ == "__main__":
    with urlopen(Request(URL, headers={"User-Agent": "HTS-Clearance-Assistant/1.0"}), timeout=45) as response:
        print(json.dumps(parse_annex(response.read())))
