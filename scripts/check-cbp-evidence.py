"""Offline negative tests for public CBP evidence and subcase extraction."""
import hashlib
import json
import runpy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

review = runpy.run_path(str(Path(__file__).with_name("review-cbp.py")))
collect = runpy.run_path(str(Path(__file__).with_name("monitor-cbp.py")))["collect"]
parse = review["parse_rows"]
validate = review["validate"]


class InstructionTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.item = dict(imn="1", messageNumber="1234567", type="CD-Cash Deposit", messageDate="12/02/2026",
                         caseNumber="C570999", publicIndicator="Y", status="Active")
        self.header = dict(self.item, category="CVD", caseNumberList=["C570999"], frDate="12/01/2026",
                           effectiveDate="12/01/2026", statusDesc="Active", accessType="Public", statusCode="AC",
                           correctionMessage=False, frCite="91 FR 100", inactiveDate="")
        self.pin = dict(message="1234567", imn="1", digest=hashlib.sha256(b"original").hexdigest(),
                        effective="2026-12-01", date="2026-12-01", sent="2026-12-02",
                        cite="91 FR 100", notice="2026-10000")

    def inspect(self, extra=None, text="original", limited=False, **changes):
        listings = [self.item] + ([extra] if extra else [])
        search = dict(resultData=listings, totalRecords=len(listings), returningLimitedResults=limited)
        body = dict(header={**self.header, **changes}, text=text)
        (self.directory / "C-570-999.json").write_text(json.dumps(search), encoding="utf8")
        (self.directory / "m1234567.json").write_text(json.dumps(body), encoding="utf8")
        return validate(self.directory, "C-570-999", self.pin)

    def test_public_header_and_digest(self):
        self.assertEqual(self.inspect()[0]["effective"], "2026-12-01")
        for patch in (dict(correctionMessage=True), dict(accessType="Private"), dict(statusDesc="Inactive"),
                      dict(caseNumberList=["A570999"]), dict(effectiveDate="12/02/2026"),
                      dict(limited=True), dict(text="new text"), dict(category="AD")):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.inspect(**patch)

    def test_same_day_and_later(self):
        for action in ("CD-Cash Deposit", "STP SUSP-Stop Suspension", "RFD CD-Refund Cash Deposit", "ORD-Order"):
            extra = dict(self.item, type=action, messageNumber="1234568")
            with self.assertRaises(ValueError):
                self.inspect(extra=extra)
            with self.assertRaises(ValueError):
                self.inspect(extra=dict(extra, messageDate="12/03/2026"))
        self.inspect(extra=dict(self.item, messageNumber="1234568", type="LIQ-Liquidation"))

    def test_monitor_isolation_and_recovery(self):
        key = "C-570-999"
        pins = {key: self.pin, "C-570-998": self.pin}
        self.inspect()
        start = collect(self.directory, pins, {}, "2026-12-02T00:00:00Z")
        self.assertEqual(start["cases"][key]["status"], "ok")
        self.assertEqual(start["cases"]["C-570-998"]["status"], "unavailable")
        for kind, args in [("changed", {"text": "updated"}), ("inactive", {"statusDesc": "Inactive"}),
                           ("newer", {"extra": dict(self.item, messageNumber="1234568")})]:
            with self.assertRaises(ValueError):
                self.inspect(**args)
            conflict = collect(self.directory, pins, start, "2026-12-02T12:00:00Z")
            self.assertEqual(conflict["cases"][key]["status"], kind)
            self.assertEqual(conflict["cases"][key]["verifiedAt"], start["attemptedAt"])
            if kind == "newer":
                self.assertEqual(conflict["cases"][key]["related"], "1234568")
            (self.directory / "C-570-999.json").unlink()
            offline = collect(self.directory, pins, conflict, "2026-12-03T00:00:00Z")
            self.assertTrue(offline["cases"][key]["retryFailed"])
            self.assertEqual(offline["cases"][key]["status"], kind)
            self.inspect()
            restored = collect(self.directory, pins, offline, "2026-12-03T12:00:00Z")
            self.assertEqual(restored["cases"][key]["status"], "ok")
            self.assertEqual(restored["cases"][key]["verifiedAt"], restored["attemptedAt"])

    def test_role_currency_and_jurisdiction(self):
        line = ("Exporter: Example\nProducer: Manufacturer\nCase numbers: A-570-999-001; A-122-999-002\n"
                "Cash deposit rate: 0.32 dollars per kilogram")
        self.assertEqual(parse("A-570-999", line), [dict(exporter="Example", producer="Manufacturer",
                                                       caseId="A-570-999-001", usdPerKg="0.32")])
        for value in (line.replace("dollars per kilogram", ""), line.replace("570-999", "570"),
                      line.replace("A-122", "A-570"), line.replace("999-001", "999-000")):
            self.assertEqual(parse("A-570-999", value), [])


if __name__ == "__main__":
    unittest.main()
