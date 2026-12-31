"""Reconcile reviewed public ACE instructions with the pinned Commerce tables.

Run check-cbp.ps1 to collect fresh responses, or pass a directory of snapshots.
This does not infer a company's identity from a substring, a prior case or HTS.
"""
import argparse
import hashlib
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from urllib.request import Request, urlopen
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/cbp-instructions.js"
PINS = ROOT / "scripts/cbp-pins.json"
# An order, postponement or correction can post after the cited determination.
EARLIER = {"A-570-220": "2026-09-30", "C-570-221": "2026-07-30", "A-570-223": "2026-10-01"}
# Only the following explicit "entered under" instructions reassign a number.
RETIRED = {"A-570-122-013": "A-570-122-000", "A-570-886-027": "A-570-886-000"}
# Omit records with incomplete company case numbers, never reconstruct them.
INCOMPLETE = {"C-570-107": "C-570-008"}
AMOUNT = re.compile(r"(?:Cash deposit(?:/subsidy)?(?: rate)?|Subsidy rate)\s*:\s*(\d+\.\d\d)\s*(%|percent|dollars per kilogram)(?: of entered value)?\.?", re.I)
PARTY = re.compile(r"(Exporter|Producer|Company|Producer and/or Exporter|Producer/Exporter):\s*(.+)", re.I)
NUMBER = re.compile(r"Case numbers?\s*:\s*(.+)", re.I)


def read(file):
    return json.loads(file.read_text(encoding="utf-8-sig"))


def check(condition, message):
    if not condition:
        raise ValueError(message)


def date(value):
    return datetime.strptime(value, "%m/%d/%Y").date().isoformat()


class InstructionIssue(ValueError):
    def __init__(self, kind, message, related=None):
        super().__init__(message)
        self.kind = kind
        self.related = related


def revision(pin):
    # Bind a successful check to this exact set of reviewed source fields.
    return hashlib.sha256(json.dumps(pin, sort_keys=True).encode()).hexdigest()[:20]


ALUMINUM = {"A-570-967", "C-570-968"}


def linked_scope(directory, docket, pin, listings):
    """Only this reviewed joint scope ruling may coexist with the earlier deposit instructions."""
    rule = pin.get("scopeRuling")
    if docket not in ALUMINUM:
        check(rule is None, docket + " unreviewed follow-up")
        return None
    check(rule and (rule["message"], rule["imn"], rule["sent"]) == ("6296403", "95519", "2026-10-23"),
          docket + " missing scope reference")
    rows = [x for x in listings if str(x["messageNumber"]) == rule["message"]]
    if len(rows) != 1:
        raise InstructionIssue("missing", docket + " joint scope ruling missing or duplicated", rule["message"])
    item = rows[0]
    if item["status"] == "Inactive":
        raise InstructionIssue("inactive", docket + " inactive scope ruling", rule["message"])
    keys = ["A570967", "C570968"]
    if not (item["publicIndicator"] == "Y" and item["status"] == "Active"
            and str(item["imn"]) == rule["imn"] and item["subtype"] == "SCOINQ"
            and item["type"] == "CD-Cash Deposit" and date(item["messageDate"]) == rule["sent"]
            and sorted(re.split(r";\s*", item["caseNumber"])) == keys):
        raise InstructionIssue("changed", docket + " inconsistent joint scope listing", rule["message"])
    result = read(directory / ("m" + rule["message"] + ".json"))
    h = result["header"]
    if h["inactiveDate"] or h["statusDesc"] == "Inactive":
        raise InstructionIssue("inactive", docket + " inactive scope header", rule["message"])
    if not (h["accessType"] == "Public" and h["statusDesc"] == "Active" and h["statusCode"] == "AC"
            and not h["correctionMessage"] and sorted(h["caseNumberList"]) == keys
            and h["category"] == "AD and CVD" and h["subtype"] == "SCO INQ-Scope Inquiry"
            and h["effectiveDate"] == h["frDate"] == h["frCite"] == ""
            and all(h[field] == item[field] for field in ("imn", "messageNumber", "messageDate", "type"))
            and hashlib.sha256(" ".join(result["text"].split()).encode()).hexdigest() == rule["digest"]):
        raise InstructionIssue("changed", docket + " scope ruling changed", rule["message"])
    return item


def validate(directory, docket, pin):
    search = read(directory / (docket + ".json"))
    listings = search["resultData"]
    key = docket.replace("-", "")
    check(search["returningLimitedResults"] is False and len(listings) == search["totalRecords"], docket)
    selected = [x for x in listings if str(x["messageNumber"]) == pin["message"] and str(x["imn"]) == pin["imn"]]
    if len(selected) != 1:
        raise InstructionIssue("missing", f"{docket} message not uniquely listed")
    item = selected[0]
    if item["status"] == "Inactive":
        raise InstructionIssue("inactive", f"{docket} message inactive")
    # Separate historical liquidation/assessment traffic from new rate,
    # scope, order, correction, refund and suspension messages.
    relevant = [x for x in listings if key in re.split(r";\s*", x["caseNumber"])
                and x["publicIndicator"] == "Y" and x["status"] == "Active"
                and x["type"].split("-")[0] not in ("LIQ", "INJ/TRO", "ALIWE", "ALI")
                # Reviewed informational update on third-country numbering.
                and (docket, x["messageNumber"], x["type"]) != ("C-570-189", "6302408", "INF-Informational")]
    if item not in relevant:
        raise InstructionIssue("missing", f"{docket} missing active public message")
    scope = linked_scope(directory, docket, pin, listings)
    others = [x for x in relevant if date(x["messageDate"]) >= date(item["messageDate"])
              and x != item and x is not scope]
    if others:
        recent = max(others, key=lambda x: (date(x["messageDate"]), str(x["messageNumber"])))
        raise InstructionIssue("newer", f"{docket} later or same-day instructions require review",
                               str(recent["messageNumber"]))
    response = read(directory / ("m" + pin["message"] + ".json"))
    h, text = response["header"], response["text"]
    if h["inactiveDate"] or h["statusDesc"] == "Inactive":
        raise InstructionIssue("inactive", f"{docket} header inactive")
    if not (h["accessType"] == "Public" and h["statusDesc"] == "Active" and not h["inactiveDate"]
          and h["statusCode"] == "AC" and not h["correctionMessage"] and h["caseNumberList"] == [key]
          and h["frCite"] == pin["cite"] and date(h["effectiveDate"]) == pin["effective"]
          and date(h["messageDate"]) == pin["sent"]
          and h["category"] == ("AD" if docket.startswith("A") else "CVD")
          and all(h[field] == item[field] for field in ("imn", "messageNumber", "messageDate", "type"))
          and date(h["frDate"]) == EARLIER.get(docket, pin["date"])
          and h["type"] == ("STP SUSP-Stop Suspension" if docket == "C-570-221" else "CD-Cash Deposit")):
        raise InstructionIssue("changed", f"{docket} inconsistent header")
    if hashlib.sha256(" ".join(text.split()).encode()).hexdigest() != pin["digest"]:
        raise InstructionIssue("changed", f"{docket} instruction changed")
    return {"revision": revision(pin), "number": pin["message"], "imn": pin["imn"], "notice": pin["notice"], "noticeDate": pin["date"],
            "sent": date(h["messageDate"]), "effective": date(h["effectiveDate"])}, text


def parse_rows(docket, text):
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    # Message 6308402 states the unit in paragraph 3 and interposes
    # a Canadian subcase in the table. Do not infer units in other messages.
    if docket == "A-570-219":
        check("cash deposit equal to the percentages identified below" in text and
              "Case Number: A-570-219-000\nThird-Country Case Number: A-122-219-000\nCash Deposit Rate: 129.73"
              in "\n".join(lines) and "Exporter: China-Wide Entity" in lines, docket)
        return [{"caseId": "A-570-219-000", "percent": "129.73", "group": "China-wide Entity"}]
    if docket == "A-570-967":
        # 6237401 maps exactly the 18 named exporters to -000. It does not
        # deactivate prior subcases or identify any particular producer.
        people = [line.split(":", 1)[1].strip() for line in lines if line.startswith("Exporter:")]
        check(len(people) == len(set(people)) == 18 and
              "Case number:  A-570-967-000\nCash deposit rate: 86.01%" in "\n".join(lines) and
              "entries of subject merchandise from these exporters should be entered under A-570-967-000." in text, docket)
        return [{"caseId": "A-570-967-000", "exporter": name, "percent": "86.01"} for name in people]
    rows = []
    for i, line in enumerate(lines):
        case = NUMBER.fullmatch(line)
        if not case:
            continue
        # Solar reviews can include third-country numbers in the same cell.
        numbers = [n.strip() for n in case[1].split(";") if n.strip().startswith(docket + "-")]
        if case[1] == INCOMPLETE.get(docket):
            continue
        if len(numbers) != 1 or not re.fullmatch(r"[AC]-570-\d{3}-\d{3}", numbers[0]):
            continue
        subcase = numbers[0]
        rate = AMOUNT.fullmatch(lines[i+1]) if i+1 < len(lines) else None
        if not rate:
            continue
        row = {"caseId": subcase, "usdPerKg" if "kilogram" in rate[2].lower() else "percent": rate[1]}
        j = i-1
        while j >= 0 and (party := PARTY.fullmatch(lines[j])):
            role = party[1].lower()
            field = role if role in ("exporter", "producer") else "company"
            if field in row:
                break
            row[field] = party[2].strip()
            j -= 1
        # In these reviews the paragraph explicitly lists all exporters
        # entering under -000. Do not pair prior subcases to names by position.
        if subcase.endswith("-000") and docket in {
                "A-570-016", "A-570-044", "A-570-106", "A-570-117", "A-570-137", "A-570-601", "A-570-890"}:
            check("entered under " + subcase in text and "deactivated" in text, docket)
            while j >= 0 and (other := PARTY.fullmatch(lines[j])):
                check(other[1].lower() == "exporter", docket)
                rows.append({**row, "exporter": other[2].strip()})
                j -= 1
            single = {"A-570-137": "012", "A-570-044": "014", "A-570-601": "036"}.get(docket)
            if single:
                row["retired"] = docket + "-" + single
                check(row["retired"] in text, docket)
        elif subcase in RETIRED:
            replacement = RETIRED[subcase]
            check("deactivated" in text and "entered under " + replacement in text, subcase)
            row.update(caseId=replacement, retired=subcase)
        elif subcase.endswith("-000"):
            subject = row.get("company") or row.get("exporter") or ""
            canonical = re.sub(r"[^a-z]", "", subject.lower())
            if canonical not in ("chinawideentity", "allothers"):
                continue  # Never give an entity rate to a name without an explicit instruction.
            row = {"caseId": subcase, "percent": row["percent"],
                   "group": "China-wide Entity" if docket.startswith("A") else "All Others"}
        if any(k in row for k in ("company", "exporter", "group")):
            rows.append(row)
    if docket == "C-570-968":
        check([row["caseId"] for row in rows] == [docket + "-" + str(n) for n in range(159, 165)] and
              all(row["percent"] == "164.29" and row["company"] for row in rows), docket)
        for row in rows:
            row.update(adverse=True, producerOrExporter=True)
    if docket in {"A-570-016", "A-570-890"}:
        for retired, name in re.findall(r"(" + docket + r"-\d{3}) \(([^()]*)\)", text):
            exact = [r for r in rows if r["exporter"] == name]
            check(len(exact) == 1 and "retired" not in exact[0], docket)
            exact[0]["retired"] = retired
        check(sum("retired" in r for r in rows) == (3 if docket == "A-570-016" else 5), docket)
    return rows


def identity(row):
    # Preserve role boundaries and complete legal names, including group members.
    return tuple(re.sub(r"[\s.,]", "", row.get(k, "")).lower()
                 for k in ("producer", "exporter", "company", "group", "percent", "usdPerKg"))


def commerce_tables():
    js = "import {depositTables} from './public/deposit-tables.js';console.log(JSON.stringify(depositTables))"
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", js], cwd=ROOT))


def verify_notice(directory, docket, pin, rows, fetch):
    """Pin each additional Commerce notice independently of the ACE message."""
    number = pin["notice"]
    filename = directory / (number[5:] + ".xml")
    if fetch:
        path = pin["date"].replace("-", "/") + "/" + number + ".xml"
        request = Request("https://www.federalregister.gov/documents/full_text/xml/" + path,
                          headers={"User-Agent": "HTS-Clearance-Assistant/1.0"})
        with urlopen(request, timeout=30) as response:
            xml = response.read().decode("utf8")
    else:
        xml = filename.read_text(encoding="utf8")
    check(hashlib.sha256(" ".join(xml.split()).encode()).hexdigest() == pin["noticeDigest"],
          number + " notice changed, review the full text")
    root = ET.fromstring(xml)
    country = "Republic China" if number == "2026-12101" else "Republic of China"
    check(root.findtext(".//DEPDOC") == "[" + docket + "]"
          and number in "".join(root.find("FRDOC").itertext())
          and country in "".join(root.find(".//SUBJECT").itertext()), number)
    # The notice can discuss separate margins and other periods. Only ACE
    # instructions associate a specific deposit amount with a company number.
    figures = set(re.findall(r"\b\d+\.\d\d\b", " ".join(root.itertext())))
    check(all(r["percent"] in figures for r in rows), docket + " rate not in reviewed notice")
    if docket == "A-570-967":
        names = [" ".join("".join(n.itertext()).split()) for n in root.findall(".//EXTRACT/FP")]
        expected = [str(i) + ". " + row["exporter"] for i, row in enumerate(rows, 1)]
        check(names[-18:] == expected and "Part of the China-Wide Entity" in " ".join(root.itertext()), docket)
    if docket == "C-570-968":
        table = [[" ".join("".join(c.itertext()).split()) for c in row.findall("ENT")]
                 for row in root.findall(".//GPOTABLE//ROW")]
        check(table == [[row["company"], "* " + row["percent"]] for row in rows] and
              "Rate based on facts available with adverse inferences." in " ".join(root.itertext()), docket)
    if fetch:
        filename.write_text(xml, encoding="utf8")


def build(directory, fetch=False):
    evidence, additions = {}, {}
    tables = commerce_tables()
    pins = read(PINS)
    check(len(pins) == 56 and set(tables).issubset(pins) and ALUMINUM.issubset(pins), "missing reviewed docket")
    check(pins["C-570-968"]["scopeRuling"] == pins["A-570-967"]["scopeRuling"], "inconsistent joint scope ruling")
    for docket, pin in pins.items():
        if docket in tables:
            table = tables[docket]
            ref = table.get("followUp") or table.get("amendment") or table["source"]
            check((ref["number"], ref["date"]) == (pin["notice"], pin["date"]), docket)
        info, body = validate(directory, docket, pin)
        if docket in ALUMINUM:
            scope = pin["scopeRuling"]
            info["scopeRuling"] = {"number": scope["message"], "imn": scope["imn"], "sent": scope["sent"]}
        evidence[docket] = info
        if docket == "C-570-221":
            check("discontinue the suspension of liquidation" in body and info["effective"] == "2026-11-27", docket)
            info["stopped"] = True
            continue
        if docket == "A-570-223":
            info["superseded"] = True  # predates the producer correction
            continue
        rows = parse_rows(docket, body)
        if docket not in tables:
            check(pin.get("product") and rows, docket)
            ids = [r["caseId"] for r in rows if not r["caseId"].endswith("-000")]
            check(len(set(ids)) == len(ids) and len(set(map(identity, rows))) == len(rows), docket + " duplicates")
            expected = len(re.findall(r"(?im)^ *case numbers?\s*:", body))
            expected += {"A-570-016": 2, "A-570-106": 5, "A-570-117": 6,
                         "A-570-890": 10, "A-570-967": 17, "C-570-107": -1}.get(docket, 0)
            check(len(rows) == expected, docket + " partial results")
            verify_notice(directory, docket, pin, rows, fetch)
            additions[docket] = {"product": pin["product"], "scope": pin["scope"],
                                 "stage": "final" if docket == "C-570-229" else "review",
                                 "source": {"date": pin["date"], "number": pin["notice"]}, "rows": rows}
            continue
        table = tables[docket]
        if docket == "A-570-220":
            check(rows == [{"caseId": "A-570-220-000", "percent": "98.79", "group": "China-wide Entity"}]
                  and info["effective"] == "2026-11-27" and "full cash deposit rate" in body, docket)
            check(len(table["rows"]) == 1 and table["rows"][0]["percent"] == "95.61"
                  and table["rows"][0]["group"] == rows[0]["group"], docket)
            info["replacement"] = rows[0]
            continue
        matches = []
        for position, entry in enumerate(table["rows"]):
            exact = [row for row in rows if identity(row) == identity(entry)]
            if len(exact) == 1 and sum(identity(a) == identity(entry) for a in table["rows"]) == 1:
                matches.append([position, exact[0]["caseId"], entry])
        info["matches"] = matches
    return evidence, additions


def render(evidence, additions):
    lines = ["// Generated by scripts/review-cbp.py. Public ACE evidence, not automatic assessment."]
    for name, data in (("instructions", evidence), ("instructionTables", additions)):
        lines.append("export const " + name + " = {")
        for key, value in data.items():
            lines.append('  "' + key + '": ' + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + ",")
        lines.append("};")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--fetch-notices", action="store_true")
    args = parser.parse_args()
    messages, extra = build(args.directory, args.fetch_notices)
    source = render(messages, extra)
    if args.write:
        OUTPUT.write_text(source, encoding="utf8")
    else:
        check(OUTPUT.read_text(encoding="utf8") == source, "ACE evidence differs from reviewed snapshot")
    print(len(messages), "ACE instructions,", len(extra), "additional dockets and FR notices,",
          sum(len(t["rows"]) for t in extra.values()), "new rows,",
          sum(len(t.get("matches", [])) for t in messages.values()), "Commerce rows matched")
