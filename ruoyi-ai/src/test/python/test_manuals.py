"""Run in a local BGE environment. Uses a disposable index and generated workbooks."""
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from openpyxl import Workbook


class ManualTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.cwd = Path(folder.name)
        (self.cwd / "bge").symlink_to(Path("bge").resolve(), target_is_directory=True)
        root = Path(__file__).resolve().parents[2] / "main/resources"
        self.script = (root / "grid_index.py").read_text() + "\n" + (root / "manual_import.py").read_text()
        self.worker = subprocess.Popen([sys.executable, "-I", "-u", str(root / "grid_index.py")],
                                       cwd=self.cwd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)

    def tearDown(self):
        self.worker.stdin.close()
        self.worker.wait(timeout=10)
        self.worker.stdout.close()

    def call(self, action, owner=1, **fields):
        print(json.dumps(dict(owner=owner, action=action, **fields)), file=self.worker.stdin, flush=True)
        return json.loads(self.worker.stdout.readline())

    def upload(self, data, owner=1):
        request = dict(owner=owner, doc="file", title="仪器.xlsx", ext="xlsx")
        payload = json.dumps(request).encode() + b"\n" + data
        out = subprocess.check_output([sys.executable, "-I", "-u", "-c", self.script, "import"],
                                      cwd=self.cwd, input=payload, timeout=40)
        return json.loads(out)

    def test_locations(self):
        book = Workbook()
        book.active.sheet_state = "hidden"
        book.active.append(["不公开的记录"])
        sheet = book.create_sheet("校验表")
        sheet.append(["型号", "校验代号"])
        sheet.append(["BZ-71", "九月"])
        sheet.append(["BZ-710", "松柏"])
        buf = BytesIO()
        book.save(buf)
        self.assertIn("failure", self.upload(b"invalid"))
        self.assertEqual([], self.call("manuals")["items"])
        self.assertFalse(self.upload(buf.getvalue())["duplicate"])
        self.assertTrue(self.upload(buf.getvalue())["duplicate"])
        hits = self.call("search", query="BZ-71 的校验代号", limit=3)["hits"]
        self.assertEqual(["校验表 · 第2行"], [hit["location"] for hit in hits])
        ref = dict(doc=hits[0]["id"], seq=hits[0]["seq"])
        self.assertIn("B2 九月", self.call("source", **ref)["content"])
        self.assertTrue(self.call("source", owner=2, **ref)["missing"])
        self.assertEqual([], self.call("manuals", owner=2)["items"])
        self.assertFalse(self.upload(buf.getvalue(), owner=2)["duplicate"])
        self.call("delete", doc="file")
        self.assertTrue(self.call("source", **ref)["missing"])
        self.assertIn("九月", self.call("source", owner=2, **ref)["body"])
        self.call("clear", owner=2)
        self.assertTrue(self.call("source", owner=2, **ref)["missing"])


if __name__ == "__main__":
    unittest.main()
