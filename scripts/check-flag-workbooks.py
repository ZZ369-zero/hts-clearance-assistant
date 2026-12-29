"""Offline regression fixtures for the public EPA and FDA workbooks."""
from datetime import date
import unittest

from flag_workbook import normalize_hts, parse_sheet


class Sheet:
    def __init__(self, flag, values, stamp="10-12-2026"):
        self.name = f"{flag}( {stamp} )"
        self.rows = [[flag+"- sample", ""], *[[v, "desc"] for v in values]]
        self.nrows = len(self.rows)
        self.ncols = 2

    def cell_value(self, i, j):
        return self.rows[i][j]


class FlagTest(unittest.TestCase):
    def test_width(self):
        self.assertEqual(normalize_hts("0810.90.4675","FD4"), "0810904675")
        self.assertEqual(normalize_hts("9801.00.11  ","FD3"), "98010011")
        self.assertEqual(normalize_hts("8421.39.01.15","EP5"), "8421390115")
        for bad in ["1234.56", "9801.00.11", "123.45.6789", "0011223344",
                    "abc8421390115", 123456789.0, "8421.39.011"]:
            with self.assertRaises(ValueError):
                normalize_hts(bad,"EP5")

    def test_rejected_snapshots(self):
        day = date(2026,12,29)
        value = "3001.90.0150"
        good = Sheet("FD2",[value])
        self.assertEqual(parse_sheet(good, "FD2", day)[2],"2026-10-12")
        wrong = Sheet("FD2",[value])
        wrong.rows[0][0] = "FD3- different table"
        for bad in [wrong, Sheet("FD3",[value]), Sheet("FD2",[]), Sheet("FD2",[value,value]),
                    Sheet("FD2",["3001.90.015"]), Sheet("FD2",[value],"02-30-2026"),
                    Sheet("FD2",[value],"01-01-2027")]:
            with self.assertRaises(ValueError):
                parse_sheet(bad,"FD2",day)


if __name__ == "__main__":
    unittest.main()
