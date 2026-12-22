import unittest
import fitz
from unittest.mock import patch
from src.inspection.verify import compare, verify


class PrintTests(unittest.TestCase):
    items = [dict(id="L001", sku="SKU001", qty=1), dict(id="L002", sku="SKU002", qty=2)]

    def test_variants(self):
        first, last = self.items
        for field, rows in [
            ("wrong", [first, dict(last, qty=3)]),
            ("wrong", [first, dict(last, sku="SKU001")]),
            ("duplicates", [first, first]),
            ("orderChanged", [last, first]),
            ("unexpected", [first, dict(last, id="L003")]),
            ("missing", [first]),
        ]:
            with self.subTest(field=field):
                self.assertTrue(compare(self.items, rows)[field])

    @patch.object(fitz.Pixmap, "save")
    def test_blank_and_invisible(self, _save):
        with fitz.open() as doc:
            page = doc.new_page()
            self.assertFalse(verify([], doc)["pass"])
            self.assertTrue(verify(self.items, doc)["emptyPages"])
            page.insert_text((45, 50), "L001 SKU001 1", color=(1, 1, 1))
            result = verify(self.items[:1], doc)
            self.assertTrue(result["invisible"])
            self.assertFalse(result["pass"])


if __name__ == "__main__":
    unittest.main()
