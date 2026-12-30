"""Reproduce reviewed China AD/CVD notice tables. No current-rate inference.

Default: verify the committed extract against the official XML. --source-dir
uses local copies named 05003.xml etc. --write requires the same review pins.
"""
import argparse
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path
from urllib.request import Request, urlopen

OUTPUT = Path(__file__).resolve().parents[1] / "public" / "deposit-tables.js"
# Publication, document, ordered Chinese tables and row counts, reviewed XML
# checksum (whitespace normalized). A change requires manual scope/date review.
NOTICES = [
    ("2026-03-16", "2026-05003", [('A-570-207', 1), ('C-570-208', 6)],
     "bb2c096ceacb9c9e462a11dba8d066a41797acbaf48de96c9c7d8404b83adb12"),
    ("2026-03-27", "2026-06008", [('A-570-192', 5), ('C-570-193', 3)],
     "8d31923a5b58276794ab9c2973a7f8bfd093739bfa26b08adc3e693e49aa6d35"),
    ("2026-05-13", "2026-09460", [('A-570-198', 41), ('C-570-199', 8)],
     "e8182e29391ceb57ea62fb85e71d3182fd493d152c081ad33505e90fd851ce97"),
    ("2026-08-06", "2026-16033", [('A-570-209', 6), ('C-570-210', 9)],
     "9ddf78740e6d2dfb5afe73719eaad6a6229ceed546191e833b8a74d188cd34e3"),
    ("2026-09-16", "2026-18924", [('A-570-215', 25), ('C-570-216', 4)],
     "0012a3c500828ad6b98c1bf791bcb77f9dd89a448c82cf96db321de889ab8c8a"),
    ("2026-10-01", "2026-20163", [('A-570-223', 18)],
     "0a7b629c5c4584c56c9d602023174155d503a9bd50e4ecd5f4ec7631b6450263"),
    ("2026-10-01", "2026-20165", [('C-570-233', 8)],
     "eb63aa80c2bf7cb12f8c6459dc0657ab28f6378502468d14d9cbf81aeac7d490"),
    ("2026-10-28", "2026-21929", [('A-570-219', 1), ('C-570-218', 21)],
     "1360f6fcf5dda4c83260325e782d23d94229b1b61e4f486b3d0906c0484e22ee"),
    ("2026-11-02", "2026-22353", [('A-570-223', 1)],
     "4507c3480b4229806a690f98ba6fbc4332d257c458c531c958650b2c43dcd200"),
    ("2026-11-17", "2026-23386", [('A-570-211', 17)],
     "ae38babaf111178a5bd2c18a0952d9f5ca850598ba57986f4799831debb67520"),
    ("2026-11-17", "2026-23393", [('C-570-212', 12)],
     "d759e69195c45a249fa30575f01c388f66cf4436d90d887aa9e117256ca6b4a5"),
    ("2026-12-03", "2026-24455", [('A-570-232', 5)],
     "112c6011d6759cad7115d7565dae166339bce2f197eccfc5cb925bad1a740402"),
    ("2026-12-14", "2026-25276", [('C-570-224', 9)],
     "3fdbed999d592bd0895cfa0dc8dd334833141186502d8c03611e09176b1f6087"),
]

# Pin the ITA product and scope separately from the rotating case feed.
IDENTITIES = {
    "A-570-192": ("Erythritol", "87f9a35ae2f6b6e2e5a3fddc8c95f63736666bd9d4d52018560408221b0483cb"),
    "A-570-198": ("Temporary Steel Fencing", "a506a8de8fa3848665f9aa5e97259a983b86e2801bbffdf34fe3ba751ad333ac"),
    "A-570-207": ("Polypropylene Corrugated Boxes", "967427f22f1f6c0456acd8d1b5cfd11275b5e9828257f63fa7b59bec5a05d539"),
    "A-570-209": ("Fiberglass Door Panels", "9132be1ea300218a9e78f8a1956141e9b6827617df776ffbb0d9d108a531d7f2"),
    "A-570-211": ("Hardwood and Decorative Plywood", "d00446aaea84bb15ab58258789537bc9b81da36e16f8df8ace6804c4a3e30036"),
    "A-570-215": ("Lysine", "121ea9903d44310097755b3e3e97d3be4af1c3db9305f225d553b3f53caab97f"),
    "A-570-219": ("Van-Type Trailers and Subassemblies Thereof", "3a476f301fb33f8b37c777195e9008962e898bb3c67291dbad0587fa0a2fa0cf"),
    "A-570-223": ("Truck Bed Covers", ""),
    "A-570-232": ("Stationary and Portable Air Compressors", ""),
    "C-570-193": ("Erythritol", "87f9a35ae2f6b6e2e5a3fddc8c95f63736666bd9d4d52018560408221b0483cb"),
    "C-570-199": ("Temporary Steel Fencing", "a506a8de8fa3848665f9aa5e97259a983b86e2801bbffdf34fe3ba751ad333ac"),
    "C-570-208": ("Polypropylene Corrugated Boxes", "967427f22f1f6c0456acd8d1b5cfd11275b5e9828257f63fa7b59bec5a05d539"),
    "C-570-210": ("Fiberglass Door Panels", "9132be1ea300218a9e78f8a1956141e9b6827617df776ffbb0d9d108a531d7f2"),
    "C-570-212": ("Hardwood and Decorative Plywood", "d00446aaea84bb15ab58258789537bc9b81da36e16f8df8ace6804c4a3e30036"),
    "C-570-216": ("Lysine", "121ea9903d44310097755b3e3e97d3be4af1c3db9305f225d553b3f53caab97f"),
    "C-570-218": ("Van-Type Trailers and Subassemblies Thereof", "3a476f301fb33f8b37c777195e9008962e898bb3c67291dbad0587fa0a2fa0cf"),
    "C-570-224": ("Truck Bed Covers", "ba35a54b2c6e0374096f933c7a781c8b845147ebadc2ee9dd6c5ff6a1cf2b96f"),
    "C-570-233": ("Stationary and Portable Air Compressors", ""),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def label(node):
    return " ".join(" ".join(node.itertext()).split())


def number(value):
    cleaned = value.lstrip("* ")
    check(re.fullmatch(r"\d{1,3}\.\d{2}", cleaned), f"unexpected percentage {value}")
    return cleaned


def extract(table, docket, count):
    headers = [label(cell).lower() for cell in table.find("BOXHD").findall("CHED")]
    ad = docket.startswith("A-")
    if ad:
        check("dumping margin" in headers[-2] and "cash deposit rate" in headers[-1], docket)
    else:
        check(headers[0] in ("company", "exporter/producer") and "subsidy rate" in headers[-1], docket)
    rows = []
    for row in table.findall("ROW"):
        cells = row.findall("ENT")  # Skip PRTPAGE markers inside a row.
        check(len(cells) == len(headers), docket)
        notes = [label(node) for node in row.iter("SU")]
        for cell in cells:
            for note in cell.findall("SU"):
                cell.remove(note)
        values = [label(cell) for cell in cells]
        item = {"percent": number(values[-1])}
        if ad:
            item["margin"] = number(values[-2])
        if any("*" in value for value in values):
            item["adverse"] = True
        if notes:
            item["footnote"] = ", ".join(notes)
        if values[0].rstrip("* ").lower() == ("china-wide entity" if ad else "all others"):
            item["group"] = "China-wide Entity" if ad else "All Others"
        elif ad:
            for role in ("producer", "exporter"):
                item[role] = values[headers.index(role)]
                check(item[role], docket)
        else:
            item["company"] = values[0]
            check(item["company"], docket)
        rows.append(item)
    check(len(rows) == count, docket)
    return rows


def build(source_dir):
    tables = {}
    for day, document, expected, digest in NOTICES:
        if source_dir:
            xml = (source_dir / (document[5:] + ".xml")).read_text(encoding="utf8")
        else:
            path = day.replace("-", "/") + "/" + document + ".xml"
            url = "https://www.federalregister.gov/documents/full_text/xml/" + path
            request = Request(url, headers={"User-Agent": "HTS-Clearance-Assistant/1.0"})
            with urlopen(request, timeout=30) as response:
                xml = response.read().decode("utf8")
        check(hashlib.sha256(" ".join(xml.split()).encode()).hexdigest() == digest,
              document + " changed, review the full notice before replacing the pin")
        root = ET.fromstring(xml)
        check(document in label(root.find("FRDOC")), document)
        check("Republic of China" in label(root.find(".//SUBJECT")), document)
        check(date.fromisoformat(day).strftime("%B %d, %Y").replace(" 0", " ") in
              label(root.find(".//DATES")), day)
        ids = re.findall(r"[AC]-570-\d{3}", label(root.find(".//DEPDOC")))
        check(ids == [key for key, _ in expected], document)
        source = {"date": day, "number": document}
        for i, (docket, count) in enumerate(expected):
            table = root.findall(".//GPOTABLE")[i]
            if document in ("2026-23386", "2026-23393"):
                check(label(table.find("TTITLE")) == "China", document)
            rows = extract(table, docket, count)
            if document == "2026-22353":
                # The correction concerns one producer/exporter combination, not
                # every row for this exporter or similarly named firms.
                prior = tables[docket]
                exporter = "Ningbo Scarman International Trading Co., Ltd."
                positions = [j for j, r in enumerate(prior["rows"])
                             if r.get("producer") == r.get("exporter") == exporter]
                check(len(positions) == 1 and rows[0]["exporter"] == exporter and
                      rows[0]["producer"] == "Ningbo Scarman Auto Parts Co., Ltd." and
                      "effective retroactively to October 1, 2026" in label(root), docket)
                prior["amendment"] = source
                prior["rows"][positions[0]] = {**rows[0], "corrected": True}
                continue
            check(docket not in tables, docket)
            product, scope = IDENTITIES[docket]
            tables[docket] = {"product": product, "scope": scope, "source": source,
                              "preliminary": "Preliminary" in label(root.find(".//SUBJECT")),
                              "rows": rows}
    check(tables.keys() == IDENTITIES.keys(), "incomplete docket list")
    return tables


def render(tables):
    def js(data):
        return json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    lines = ["// Generated by scripts/review-deposit-tables.py from reviewed Federal Register XML.",
             "// Historical notice evidence only. Do not use as a rate feed.", "export const depositTables = {"]
    for docket, table in sorted(tables.items()):
        metadata = {key: value for key, value in table.items() if key != "rows"}
        lines.append("  " + js(docket) + ": " + js(metadata)[:-1] + ',"rows":[')
        lines.extend("    " + js(row) + "," for row in table["rows"])
        lines.append("  ]},")
    return "\n".join(lines + ["};", ""])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    tables = build(args.source_dir)
    result = render(tables)
    if args.write:
        OUTPUT.write_text(result, encoding="utf8")
    else:
        check(OUTPUT.read_text(encoding="utf8") == result, "reviewed deposit extract mismatch")
    print(len(NOTICES), "notices,", len(tables), "dockets,",
          sum(len(t["rows"]) for t in tables.values()), "rows including country/all-others groups")
