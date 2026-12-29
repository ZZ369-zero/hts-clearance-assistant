"""Read the six CustomsInfo flag workbooks. Never infer a missing HTS digit."""
import re
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

import xlrd

FLAGS = ("EP3", "EP5", "FD1", "FD2", "FD3", "FD4")


def download(url, timeout):
    request = Request(url, headers={"User-Agent": "hts-clearance-assistant/1.0",
                                    "Accept": "application/vnd.ms-excel,application/octet-stream"})
    with urlopen(request, timeout=timeout) as response:
        payload = response.read(8_000_001)
        modified = response.headers.get("Last-Modified")
    if not payload.startswith(bytes.fromhex("D0CF11E0A1B11AE1")) or len(payload) > 8_000_000:
        raise ValueError("Unexpected flag workbook format or size")
    stamp = parsedate_to_datetime(modified).astimezone(timezone.utc) if modified else None
    return payload, stamp.isoformat().replace("+00:00", "Z") if stamp else ""


def normalize_hts(value, flag):
    if isinstance(value, float) and value.is_integer():
        value = str(int(value))
    text = str(value).strip()
    if re.fullmatch(r"\d{10}|\d{4}\.\d{2}\.\d{2}\.?\d{2}", text):
        code = text.replace(".", "")
    elif flag.startswith("FD") and re.fullmatch(r"98\d{2}\.\d{2}\.\d{2}|98\d{6}", text):
        code = text.replace(".", "")
    else:
        raise ValueError("Ambiguous HTS format")
    if code.startswith("00"):
        raise ValueError("Invalid HTS chapter")
    return code


def parse_sheet(sheet, flag, today):
    match = re.fullmatch(r"([A-Z]{2}\d)\s*\(\s*(\d{1,2})-(\d{1,2})-(\d{4})\s*\)", sheet.name.strip())
    if (flag not in FLAGS or not match or match[1] != flag or sheet.ncols < 2 or sheet.nrows < 2 or
            not re.match(r"^" + flag + r"\s*-", str(sheet.cell_value(0, 0)).strip())):
        raise ValueError("Flag sheet or column heading mismatch: " + flag)
    stamp = date(int(match[4]), int(match[2]), int(match[3]))
    if stamp > today:
        raise ValueError("Future source date for " + flag)
    rows = {}
    for row in range(1, sheet.nrows):
        raw = sheet.cell_value(row, 0)
        description = str(sheet.cell_value(row, 1) or "").strip()
        if raw == "" and not description:
            continue
        try:
            hts = normalize_hts(raw, flag)
        except ValueError as exc:
            raise ValueError(f"{flag} row {row+1}: {exc}") from exc
        if hts in rows or not description:
            raise ValueError(f"Duplicate or incomplete {flag} row {row+1}")
        rows[hts] = description
    if not rows:
        raise ValueError("Empty flag table " + flag)
    return list(rows.items()), sheet.name, stamp.isoformat()


def parse_workbook(payload, flag):
    workbook = xlrd.open_workbook(file_contents=payload)
    if workbook.nsheets != 1:
        raise ValueError("Unexpected number of flag tables")
    return parse_sheet(workbook.sheet_by_index(0), flag, datetime.now(timezone.utc).date())
