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

    def test_cover_model_with_standards(self):
        book = Workbook()
        sheet = book.active
        sheet.append(["说明书", "备注"])
        sheet.append(["型号 SFZ10-31500/110", "IEC60076-1 ISO9001 GB/T1094.1 DL/T572 IP65"])
        sheet.append(["高压套管", "档案编号为青岚三号"])
        buf = BytesIO()
        book.save(buf)
        self.assertFalse(self.upload(buf.getvalue())["duplicate"])
        scope = dict(model="SFZ10-31500/110", family="变压器", part="高压套管组")
        items = self.call("related", scope=scope)["items"]
        self.assertEqual(["SFZ10-31500/110"], [item["model"] for item in items])
        self.assertIn("第3行", items[0]["label"])
        query = "SFZ10-31500/110 高压套管档案编号"
        hits = self.call("search", query=query, limit=3)["hits"]
        self.assertIn("青岚三号", hits[0]["body"])
        different = dict(scope, model="SFZ10-31500/1100")
        self.assertFalse(self.call("related", scope=different)["items"])

    def test_association(self):
        book = Workbook()
        sheet = book.active
        sheet.append(["设备型号", "零件", "联调编号"])
        sheet.append(["SFZ10-31500/110", "高压侧套管", "蓝鲸六号"])
        sheet.append(["SFZ10-31500/1100", "高压套管", "控制组"])
        sheet.append(["SFZ10-31500/110", "低压套管", "金桂三号"])
        sheet.append(["SFZ10-31500/110", "伞裙", "其他部件"])
        buf = BytesIO()
        book.save(buf)
        self.assertFalse(self.upload(buf.getvalue())["duplicate"])
        scope = dict(model="sfz10－31500/110", family="变压器", part="高压套管组")
        items = self.call("related", scope=scope)["items"]
        self.assertEqual(1, len(items))
        self.assertIn("第2行", items[0]["label"])
        piece = dict(scope,part="高压套管组 · 绝缘套与伞裙")
        self.assertEqual(items, self.call("related", scope=piece)["items"])
        self.assertEqual([], self.call("related", scope=scope, owner=2)["items"])
        self.assertEqual([], self.call("related", scope=dict(scope,model="SFZ10-31500/11"))["items"])
        low = self.call("related", scope=dict(scope,part="低压套管组"))["items"]
        self.assertIn("第4行", low[0]["label"])
        result = self.call("search", scope=scope, query="高压侧套管联调编号", limit=5)
        self.assertEqual(["Sheet · 第2行"], [r["location"] for r in result["hits"]])
        self.call("clear")
        self.assertFalse(self.call("related", scope=scope)["items"])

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
