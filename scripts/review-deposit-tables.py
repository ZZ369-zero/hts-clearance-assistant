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
    # Zero rows denotes an order or follow-up referring to the earlier rate table.
    ("2025-08-15", "2025-15522", [('A-570-186', 14)],
     "24c77f4c36fb5de33854e9e10473f37b287e6a7321bce954766dddead3bbbbe8"),
    ("2025-08-15", "2025-15525", [('C-570-187', 8)],
     "39870f12bb8562d2db6749b47c5a20923331fc7eebc01978814db09b42f3204a"),
    ("2025-08-28", "2025-16552", [('A-570-196', 1)],
     "b2f8b7a8e8d6d71fecedca7b156c5e5e9534af3ef0132f2a63dd5176661f5f89"),
    ("2025-08-28", "2025-16553", [('C-570-197', 11)],
     "c34f6ca0473bd90db0297882c26dcfe1a56aee39b6463117cf8c663201205716"),
    ("2025-09-30", "2025-18891", [('A-570-182', 58)],
     "abfd79b1ee70c1ff8c8e8478c2d908dc5a6901a90c58ff9ce122c46a0638f09c"),
    ("2025-09-30", "2025-18892", [('C-570-183', 4)],
     "a7d97b8d39b01dfa7a35a1d5638d211d2724bea0e7a810684f1527fea73ce70b"),
    ("2026-01-23", "2026-01282", [('A-570-186', 0), ('C-570-187', 0)],
     "20bfb3c521e3f087e6a328e1644abe7c577b1d6d55c23127c7caa675d317dfca"),
    ("2026-01-26", "2026-01454", [('A-570-196', 0), ('C-570-197', 0)],
     "73d900b3b6153d2053de7e4bfa8c60a83468aef64e29bdccf955424a58f29e64"),
    ("2026-01-27", "2026-01604", [('A-570-182', 0)],
     "dd8f6132d2dd1f3045fb33df96df905fad6948882a326dbec4f10db41d0b13c6"),
    ("2026-01-27", "2026-01605", [('C-570-183', 0)],
     "1cc528e9d881b675f8e0a8b2f6ebbc31cbede424054eba4e3456a241791e8551"),
    ("2026-02-23", "2026-03485", [('C-570-185', 3)],
     "5cefe7499943c704741e145c4f5879fa42d2a2c731c5036183a81f4a7e778d25"),
    ("2026-04-06", "2026-06649", [('C-570-189', 5)],
     "7f330d581894048e1dc75a94acb6717f1a5c0247c05d09c30cbaa9414c0a77d8"),
    ("2026-06-25", "2026-12771", [('A-570-200', 3)],
     "5cb93419e7a106cb768c6f302d22a6342472c0bec6001fd7028f8049c9391d6d"),
    ("2026-07-30", "2026-15397", [('C-570-221', 3)],
     "cc8a0f51e9d178e8d649979516d1a0b75cbd6b18141951cd6f15625971c4e663"),
    ("2026-09-24", "2026-19518", [('C-570-221', 0)],
     "11af91383abd7c9fdfd1149df49090b536a84b9e67b986444e70ac3ecc36c969"),
    ("2026-09-30", "2026-20030", [('A-570-220', 1)],
     "9f955f567cdbbc0bd833867dfd3c2f2031c167bcbbf90064015890260514d71c"),
    ("2026-10-19", "2026-21294", [('A-570-220', 0)],
     "5588a252fe0f58b8c0479fc75460d710753c519a4b28b2c96feffafd6f04e304"),
    ("2026-09-24", "2026-19530", [('C-570-231', 3)],
     "4d952c6251c06eaefb4b5dee37cd639164a2eeca27fe1bbc361dea748ee22672"),
    ("2026-10-08", "2026-20692", [('C-570-235', 8)],
     "d5b191cd5008d0a31a00229e722b8b7e51f259234a66adeec97f035d5b0f6969"),
    ("2026-11-06", "2026-22710", [('A-570-234', 1)],
     "b3d744898925c1cb30708a45ef16c814f7256d765c05835fc96a4269bf48613e"),
    ("2026-11-10", "2026-22942", [('A-570-227', 1)],
     "8170a149589f05fb6b4bc68c75b13b2ff12977ebe4a4f2d6582298d6faa8e94e"),
    ("2026-11-25", "2026-23983", [('A-570-230', 4)],
     "b15e4ba3faabe537ae535fe458dea671bd6d4701524e8081909fe38199d70222"),
    ("2026-11-30", "2026-24180", [('C-570-239', 8)],
     "d4847f7f7a0dc38d850eaae412487275dce247e65008b8a81554def371168882"),
    ("2026-12-04", "2026-24563", [('A-570-228', 1)],
     "82db13f346590456910631456012a01f344e12fe3e7ec276a5f2280a8fab225b"),
    ("2026-12-21", "2026-25918", [('A-570-904', 3)],
     "02243d7b359a19e45b24383398ad3ddaa75d78e1eac525fc3bfacf30e5c4daa3"),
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
    "A-570-182": ("Thermoformed Molded Fiber Products", "30a5d31a3659c5652d9f5d3a9c937ab9a57b68b8d7fe1e979c682297895efdbc"),
    "A-570-186": ("Overhead Door Counterbalance Torsion Springs", "8605a3e087ea0b2048fbdb6fe048054b1ab10de85eedcab684f596f9455b98eb"),
    "A-570-196": ("Slag Pots", "9bee8b700edf8c41916347d33397a5ceae6dc26ee85ab63262d93b7af737beae"),
    "A-570-200": ("Methylene Diphenyl Diisocyanate", "a15899f4891da928e89c00e6b24dbab171b33e568bd4814295e37afd16693868"),
    "A-570-220": ("Large Diameter Graphite Electrodes", ""),
    "A-570-227": ("PTMEG", ""),
    "A-570-228": ("Tin Mill Products", ""),
    "A-570-230": ("Tris(hydroxymethyl)aminomethane", ""),
    "A-570-234": ("CBS", ""),
    "A-570-904": ("Activated Carbon", "4c670ec24e121ebf2c31a7063b954afa9012275c06a711bd21350e96bc315e62"),
    "C-570-183": ("Thermoformed Molded Fiber Products", "30a5d31a3659c5652d9f5d3a9c937ab9a57b68b8d7fe1e979c682297895efdbc"),
    "C-570-185": ("Hard Empty Capsules", "7efed83aeb4f261bc3b10cc3dd06171314a6d636a3c2786aab824fdcc620a42a"),
    "C-570-187": ("Overhead Door Counterbalance Torsion Springs", "8605a3e087ea0b2048fbdb6fe048054b1ab10de85eedcab684f596f9455b98eb"),
    "C-570-189": ("Float Glass Products", "642ea131ce74fd94456bdeea945be8da27d59cc212b544f5ff2ac4a2ba9e88de"),
    "C-570-197": ("Slag Pots", "9bee8b700edf8c41916347d33397a5ceae6dc26ee85ab63262d93b7af737beae"),
    "C-570-221": ("Large Diameter Graphite Electrodes", ""),
    "C-570-231": ("Tris(hydroxymethyl)aminomethane", ""),
    "C-570-235": ("CBS", ""),
    "C-570-239": ("Choline Salts", ""),
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def label(node):
    return " ".join(" ".join(node.itertext()).split())


def number(value):
    cleaned = value.strip("* ")
    check(re.fullmatch(r"\d{1,3}\.\d{2}", cleaned), f"unexpected rate {value}")
    return cleaned


# Only these two notices expressly instruct that the single margin column
# equals the deposit. Do not infer this for tables missing an adjusted column.
MARGIN_AS_DEPOSIT = {"2026-12771", "2026-22942"}
ORDER_LINKS = {
    "A-570-186": ("2025-15522", "90 FR 39369"),
    "C-570-187": ("2025-15525", "90 FR 39374"),
    "A-570-196": ("2025-16552", "90 FR 41990"),
    "C-570-197": ("2025-16553", "90 FR 41986"),
    "A-570-182": ("2025-18891", "90 FR 46800"),
    "C-570-183": ("2025-18892", "90 FR 46787"),
    "A-570-220": ("2026-20030", "91 FR 61828"),
    "C-570-221": ("2026-15397", "91 FR 48076"),
}


def carbon_entries(root, table):
    """A-570-904 uses USD/kg. Never put this value into a percent field."""
    check(label(table.find("BOXHD")) == "Exporter Weighted-average dumping margin (USD/KG)", "carbon unit")
    rates = [[label(cell) for cell in row.findall("ENT")] for row in table.findall("ROW")]
    check(len(rates) == 3 and rates[2][0] == "Separate Rate for Non-Examined Companies*", "carbon rows")
    rows = [{"exporter": name, "usdPerKg": number(rate)} for name, rate in rates[:2]]
    match = re.search(r"existing rate for the China-wide entity of (\d+\.\d+) USD per KG", label(root))
    check(match, "China-wide instructions missing")
    country = number(match[1])
    appendix = None
    counts = {"II": 0, "III": 0}
    for el in root.find(".//SUPLINF").iter():
        if el.tag == "HD" and label(el).startswith("Appendix "):
            appendix = label(el).split()[-1]
        if el.tag != "FP" or appendix not in counts:
            continue
        item = re.fullmatch(r"(\d+)\. (.+)", label(el))
        counts[appendix] += 1
        check(item and int(item[1]) == counts[appendix], "carbon appendix order")
        # Keep joint company names together. The 5 entities in III are not
        # separate-rate recipients and cannot be assigned the Appendix II rate.
        rows.append({"exporter": item[2], "appendix": appendix,
                     "usdPerKg": number(rates[2][1]) if appendix == "II" else country})
    check(counts == {"II": 13, "III": 5}, "carbon appendices changed")
    rows.append({"group": "China-wide Entity", "usdPerKg": country})
    return rows


def extract(table, docket, count, document):
    headers = [label(cell).lower() for cell in table.find("BOXHD").findall("CHED")]
    ad = docket.startswith("A-")
    if ad:
        if document in MARGIN_AS_DEPOSIT:
            check("dumping margin (percent)" in headers[-1], docket)
        else:
            check("dumping margin" in headers[-2] and "cash deposit rate" in headers[-1], docket)
    else:
        check(headers[0] in ("company", "exporter/producer") and "subsidy rate" in headers[-1], docket)
    source_rows = table.findall("ROW")
    if document == "2026-03485":
        # Countries are inline section headers within one GPOTABLE.
        sections = [(i, label(row)) for i, row in enumerate(source_rows) if len(row.findall("ENT")) == 1]
        check([name for _, name in sections] == ["Brazil", "China", "India", "Vietnam"], document)
        source_rows = source_rows[sections[1][0]+1:sections[2][0]]
    rows = []
    for row in source_rows:
        cells = row.findall("ENT")  # Skip PRTPAGE markers inside a row.
        check(len(cells) == len(headers), docket)
        notes = [label(node) for node in row.iter("SU")]
        for cell in cells:
            for note in cell.findall("SU"):
                cell.remove(note)
        values = [label(cell) for cell in cells]
        item = {"percent": number(values[-1])}
        if ad:
            item["margin"] = item["percent"] if document in MARGIN_AS_DEPOSIT else number(values[-2])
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
            if not count:
                prior = tables[docket]
                linked, citation = ORDER_LINKS[docket]
                check(prior["source"]["number"] == linked and citation in label(root), document)
                prior["followUp"] = source
                continue
            table = root.findall(".//GPOTABLE")[i]
            if document in ("2026-23386", "2026-23393", "2026-06649"):
                check(label(table.find("TTITLE")) == "China", document)
            if document in MARGIN_AS_DEPOSIT:
                check(re.search(r"cash deposits? equal to the estimated weighted-average dumping margin", label(root)),
                      document)
            rows = (carbon_entries(root, table) if document == "2026-25918"
                    else extract(table, docket, count, document))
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
            subject = label(root.find(".//SUBJECT"))
            if "Administrative Review" in subject:
                stage = "review"
            elif "Preliminary" in subject:
                stage = "preliminary"
            elif "Duty Order" in subject:
                stage = "order"
            else:
                check("Final Affirmative" in subject, document)
                stage = "final"
            tables[docket] = {"product": product, "scope": scope, "source": source,
                              "stage": stage, "rows": rows}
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
