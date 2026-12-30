"""Workflow 内のレポート処理を GitHub への投稿なしで検査する。"""
import json
import shutil
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[2] / ".github/workflows"
SOURCE = (WORKFLOWS / "frontend.yml").read_text()
SCRIPT = textwrap.dedent(SOURCE.split("          script: |\n")[-1])
RUNNER = r"""
const {script, stale, bot} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
const marker = "<!-- ci-coverage-report -->";
const output = data => process.stdout.write(JSON.stringify(data));
const pr = {number: 2, head: {sha: "tested"}};
const context = {payload:{pull_request:pr}, issue:{number:2}, repo:{}};
const github = {
  paginate: async () => [{body:marker, user:{login:"human"}, id:4},
    ...(bot ? [{body:marker, user:{login:"github-actions[bot]"},id:5}] : [])],
  rest: {pulls:{get: async () => ({data:{state:"open", head:{sha:stale?"new":"tested"}}})},
    issues:{createComment:output, updateComment:output}}
};
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
new AsyncFunction("github","context","require",script)(github,context,require);
"""


@unittest.skipUnless(shutil.which("node"), "Node.js が必要")
class FrontendReport(unittest.TestCase):
    def execute(self, stale=False, bot=False):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work) / "report"
            (folder / "coverage").mkdir(parents=True)
            total = {key: {"pct": 80} for key in ("lines", "branches", "functions", "statements")}
            summary = {"total": total, "ok.ts": total, "low.ts": {"lines": {"pct": 79}}}
            (folder / "coverage/coverage-summary.json").write_text(json.dumps(summary))
            suites = [dict(name=f"f{i}", startTime=1, endTime=i+1,
                           assertionResults=[dict(fullName=f"check|{i}", duration=i)]) for i in range(12)]
            (folder / "vitest-results.json").write_text(json.dumps(dict(
                numPassedTests=12, numTotalTests=12, testResults=suites)))
            data = json.dumps(dict(script=SCRIPT, stale=stale, bot=bot))
            return subprocess.check_output(["node", "-e", RUNNER], cwd=work, input=data, text=True)

    def test_ranking_and_threshold(self):
        created = json.loads(self.execute())
        self.assertEqual(created["issue_number"], 2)
        body = created["body"]
        self.assertIn("low.ts", body)
        self.assertNotIn("ok.ts", body)
        self.assertIn("12件成功", body)
        self.assertIn("tested", body)
        files, tests = body.split("<details>")
        self.assertLess(files.index("f11"), files.index("f10"))
        self.assertNotIn("f6", files)
        self.assertIn("check 2`", tests)
        self.assertNotIn("check 1`", tests)

    def test_only_update_own_comment_on_current_revision(self):
        self.assertEqual(json.loads(self.execute(bot=True))["comment_id"], 5)
        self.assertEqual(self.execute(stale=True), "")

    def test_pr_map_uses_default_branch(self):
        source = (WORKFLOWS / "pr-explain.yml").read_text()
        request = (WORKFLOWS / "pr-explain-request.yml").read_text()
        self.assertIn("  pull_request:", request)
        self.assertIn("permissions: {}", request)
        self.assertNotIn(": write", request)
        self.assertNotIn("concurrency:", request)
        self.assertIn("github.event.changes.base == null", request)
        self.assertIn("workflows: [PR Explain Request]", source)
        self.assertNotIn("  pull_request:", source)
        self.assertIn("display_title != 'Metadata only'", source)
        self.assertIn("head_repository.full_name == github.repository", source)
        self.assertIn("ref: $" + "{{ github.sha }}", source)
        self.assertNotIn("concurrency:", source.split("  change-map:")[0])
        self.assertIn("data.head.sha === HEAD_SHA && data.base.ref === BASE_BRANCH", source)
        self.assertIn("steps.latest.outputs.ready", source)
