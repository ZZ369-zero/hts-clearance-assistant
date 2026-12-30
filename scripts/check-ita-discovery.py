"""Offline checks for Federal Register pagination and ITA table/scope isolation."""
import json
import runpy
import unittest
from datetime import date
from pathlib import Path

collector = runpy.run_path(str(Path(__file__).with_name("collect-ita-cases.py")))


class CaseTests(unittest.TestCase):
    def test_pages(self):
        def page(day, docket):
            return json.dumps({"count": 2, "total_pages": 2, "results": [{
                "publication_date": "2026-10-" + day, "docket_ids": [docket],
                "html_url": "https://www.federalregister.gov/documents/2026/10/" + day + "/2026-12345/demo"}]})
        records = [page("03", "A-570-123, C-570-124, A-570-1234"), page("01", "A-570-123, C-122-789")]
        query = collector["discover"]
        days = (date(2026, 1, 1), date(2026, 12, 31))
        notices, summary = query(*days, lambda url: records[1 if "page=2" in url else 0])
        self.assertEqual(set(notices), {"A-570-123", "C-570-124"})
        self.assertIn("/03/", notices["A-570-123"])
        self.assertEqual(summary["documents"], 2)
        self.assertEqual(summary["multipleLatest"], [])
        records[1] = page("03", "A-570-123").replace("12345/demo", "54321/second")
        _, summary = query(*days, lambda url: records[1 if "page=2" in url else 0])
        self.assertEqual(summary["multipleLatest"], ["A-570-123"])
        with self.assertRaises(ValueError):
            query(*days, lambda url: records[0])
        with self.assertRaises(ValueError):
            query(*days, lambda url: records[0].replace("register.gov/", "register.gov.example/"))

    def test_sections(self):
        html = ('<h3>Case #A-570-123</h3><h5>China</h5><h5>Sample</h5>'
                '<div class="hts-item">1234.56.78.91</div><div class="hts-item">1234.56</div>'
                '<div id="scope"><h2>Scope of the Order</h2><div class="demo3 scope-text">'
                'Scope text. Product excluded under 1234.56.7892 and 1234.56.7891.</div></div>'
                '<div id="completed">1234.56.7893</div>')
        parse = collector["parse_case"]
        item = parse("A-570-123", html)
        self.assertEqual(item["codes"], ["1234567891"])
        self.assertEqual(item["unparsedNumbers"], ["1234.56"])
        self.assertEqual(item["scope"]["references"], ["1234567892"])
        self.assertNotEqual(item["scope"]["digest"], parse("A-570-123", html.replace("excluded", "listed"))["scope"]["digest"])
        for bad in ("China", "A-570-123", "Scope of the Order"):
            with self.assertRaises(ValueError):
                parse("A-570-123", html.replace(bad, "changed"))


if __name__ == "__main__":
    unittest.main()
