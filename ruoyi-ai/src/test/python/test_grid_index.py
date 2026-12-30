"""Run from the directory containing bge/ with the local inference Python."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


class LocalRetrieval(unittest.TestCase):
    def start(self, folder):
        script = Path(__file__).resolve().parents[2] / "main/resources/grid_index.py"
        self.proc = subprocess.Popen([sys.executable, "-I", "-u", str(script)], cwd=folder,
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.addCleanup(self.stop)

    def stop(self):
        if self.proc.poll() is None:
            self.proc.stdin.close()
            self.proc.wait(timeout=10)
            self.proc.stdout.close()
        self.assertEqual(0, self.proc.returncode)

    def call(self, action, owner=1, **fields):
        print(json.dumps(dict(owner=owner, action=action, **fields)), file=self.proc.stdin, flush=True)
        result = json.loads(self.proc.stdout.readline())
        self.assertNotIn("error", result)
        return result

    def test_retrieval(self):
        with TemporaryDirectory() as folder:
            Path(folder, "bge").symlink_to(Path("bge").resolve(), target_is_directory=True)
            self.start(folder)
            self.call("add", doc="a", title="变压器", text="高压套管测温资料的联调代号为青松七号。")
            self.call("add", doc="b", title="风机", text="风电叶片振动监测资料代号为白云八号。")
            self.call("add", owner=2, doc="a", title="独立资料", text="仅第二账号可见。")
            self.stop()
            self.start(folder)
            self.assertEqual(2, self.call("status")["chunks"])
            for query, doc in [("高压套管的温度档案编号", "a"), ("风力发电机叶片振动的编号", "b")]:
                self.assertEqual(doc, self.call("search", query=query, limit=2)["hits"][0]["id"])
            self.assertEqual([], self.call("search", query="明天北京天气如何", limit=2)["hits"])
            self.call("delete", doc="a")
            self.assertEqual(1, self.call("status")["chunks"])
            self.call("clear")
            self.assertEqual(0, self.call("status")["chunks"])
            self.assertEqual(1, self.call("status", owner=2)["chunks"])
            self.stop()


if __name__ == "__main__":
    unittest.main()
