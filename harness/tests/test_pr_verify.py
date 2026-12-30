import json
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

check = runpy.run_path(str(Path(__file__).parents[1] / "verify.py"))["check"]
plan = [{"id": "画像", "action": "画像を読む", "expected": "JPEG"}]
result = dict(id="画像", sha="v1", actual="JPEG", evidence="方式を表示したログ", status="確認済み")


class EvidenceTest(unittest.TestCase):
    def test_recheck_after_change(self):
        check(plan, [result], "v1")
        with self.assertRaises(ValueError):
            check(plan, [result], "v2")
        check(plan, [dict(result, sha="v2")], "v2")

    def test_incomplete_records(self):
        for rows in ([], [result, result], [dict(result, id="別")],
                     [dict(result, evidence=" ")], [dict(result, actual=None)],
                     [dict(result, status="未確認")], [dict(result, status="不一致")]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                check(plan, rows, "v1")

    def test_plan_needs_conditions(self):
        for items in ([], plan * 2, [dict(plan[0], expected="")]):
            with self.assertRaises(ValueError):
                check(items, [result], "v1")

    def test_cli_rejects_untracked_files_even_when_hidden_by_git_config(self):
        script = Path(__file__).resolve().parents[1] / "verify.py"
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            repo = root / "repo"
            subprocess.run(["git", "init", "-q", repo], check=True)

            def git(*args):
                return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()

            git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                "commit", "--allow-empty", "-qm", "base")
            git("config", "status.showUntrackedFiles", "no")
            (root / "plan").write_text(json.dumps(plan))
            (root / "result").write_text(json.dumps([dict(result, sha=git("rev-parse", "HEAD"))]))
            command = [sys.executable, script, root / "plan", root / "result"]
            extra = repo / "untracked.ts"
            extra.touch()
            rejected = subprocess.run(command, cwd=repo, capture_output=True, text=True)
            self.assertEqual(rejected.returncode, 1)
            self.assertIn("未コミット", rejected.stderr)
            extra.unlink()
            subprocess.run(command, cwd=repo, check=True, capture_output=True)
