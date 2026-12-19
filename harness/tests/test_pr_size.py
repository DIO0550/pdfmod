"""実際の push の成否と、送信先のブランチを確認する。"""

import subprocess
import tempfile
import unittest
from pathlib import Path

HOOKS = Path(__file__).resolve().parents[1] / "hooks"


class PushSizeTest(unittest.TestCase):
    def git(self, *args, ok=True):
        result = subprocess.run(["git", *args], cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stderr

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "work"
        self.root.mkdir()
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.org")
        self.git("config", "core.hooksPath", "/dev/null")
        self.git("init", "--bare", "../remote")
        self.git("remote", "add", "origin", "../remote")
        self.write("base", 1)
        self.write("source.ts", 1000)
        self.commit()
        self.git("push", "origin", "main")
        self.git("switch", "-c", "feature/topic")
        self.git("config", "core.hooksPath", str(HOOKS))

    def write(self, name, lines):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("line\n" * lines)
        self.git("add", "--", name)

    def commit(self):
        self.git("commit", "-m", "fixture")

    def test_cumulative_boundaries(self):
        for lines in (200, 201, 400, 401):
            with self.subTest(lines=lines):
                self.write("src.ts", lines)
                self.commit()
                output = self.git("push", "origin", "HEAD", ok=lines <= 400)
                self.assertIn(f"実装・設定 {lines}行", output)
                self.assertEqual("警告" in output, lines in (201, 400))
                self.assertEqual("拒否" in output, lines == 401)
        self.git("diff", "--exit-code", "HEAD^", "origin/feature/topic")

    def test_additions_and_deletions(self):
        self.write("src.rs", 400)
        self.write("base", 0)
        self.commit()
        self.assertIn("実装・設定 401行", self.git("push", "origin", "HEAD", ok=False))

    def test_separate_counts_and_rename(self):
        for path in ("__tests__/a.ts", "a.test.ts", "a.test-d.ts", "tests.rs", "tests/a.rs",
                     "README.md", "docs/guide.html", "pnpm-lock.yaml", "rust/Cargo.lock"):
            self.write(path, 401)
        (self.root / "asset").write_bytes(b"\0")
        self.git("add", "--", "asset")
        self.git("mv", "base", "a\tb\nc")
        self.commit()
        output = self.git("push", "origin", "HEAD")
        self.assertIn("実装・設定 0行 | テスト 2005行 | 文書 802行 | 生成物 802行 | バイナリ 1件", output)

    def test_stack_and_manual_check(self):
        self.write("parent.rs", 300)
        self.commit()
        self.git("push", "origin", "HEAD:refs/heads/parent")
        self.write("child.rs", 150)
        self.commit()
        self.git("push", "origin", "HEAD", ok=False)
        self.git("config", "branch.feature/topic.prBase", "parent")
        manual = subprocess.run([HOOKS / "pre-push", "--check"], cwd=self.root,
                                text=True, capture_output=True, check=True)
        self.assertIn("実装・設定 150行", manual.stderr)
        self.assertIn("実装・設定 150行", self.git("push", "origin", "HEAD"))

    def test_multiple_refs_use_pushed_commit(self):
        self.write("large.ts", 401)
        self.commit()
        self.git("switch", "main")
        self.git("branch", "small")
        output = self.git("push", "origin", "small", "feature/topic:large", ok=False)
        self.assertIn("large (base: origin/main) 実装・設定 401行", output)
        self.git("ls-remote", "--exit-code", "origin", "refs/heads/small", ok=False)

    def test_missing_base_still_allows_tag_and_deletion(self):
        self.git("push", "origin", "HEAD")
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        self.write("a", 1)
        self.commit()
        self.assertIn("git fetch", self.git("push", "origin", "HEAD", ok=False))
        self.git("tag", "v1")
        self.git("push", "origin", "v1", ":feature/topic")

    def test_rename_counts_deletions_as_source_and_additions_as_tests(self):
        self.git("mv", "source.ts", "source.test.ts")
        (self.root / "source.test.ts").write_text("line\n" * 599 + "new test\n")
        self.git("add", "--", "source.test.ts")
        self.commit()
        output = self.git("push", "origin", "HEAD", ok=False)
        self.assertIn("実装・設定 401行 | テスト 1行", output)

    def test_same_named_tag_keeps_the_configured_parent(self):
        self.write("parent.rs", 300)
        self.commit()
        self.git("push", "origin", "HEAD:refs/heads/parent")
        self.git("tag", "feature/topic")
        self.git("config", "branch.feature/topic.prBase", "parent")
        self.write("child.rs", 150)
        self.commit()
        expected = "feature/topic (base: origin/parent) 実装・設定 150行"
        manual = subprocess.run([HOOKS / "pre-push", "--check"], cwd=self.root,
                                text=True, capture_output=True)
        self.assertEqual(manual.returncode, 0, manual.stderr)
        self.assertIn(expected, manual.stderr)
        self.assertIn(expected, self.git("push", "origin", "HEAD:refs/heads/feature/topic"))

    def sha(self, ref):
        return subprocess.check_output(["git", "rev-parse", ref], cwd=self.root, text=True).strip()

    def ci(self, base, head, ok=True):
        result = subprocess.run([HOOKS / "pre-push", "--ci", base, head], cwd=self.root,
                                stdin=subprocess.DEVNULL, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stderr

    def test_ci_uses_event_commits_on_detached_head(self):
        self.write("parent.rs", 300)
        self.commit()
        parent = self.sha("HEAD")
        self.write("child.rs", 150)
        self.commit()
        child = self.sha("HEAD")
        self.git("switch", "--detach", "main")
        output = self.ci(parent, child)
        self.assertIn("実装・設定 150行", output)
        self.assertNotIn("::warning::", output)
        self.assertIn("::error::", self.ci(self.sha("main"), child, ok=False))

    def test_ci_warns_at_400_and_fails_at_401(self):
        base = self.sha("main")
        self.write("code.rs", 400)
        self.write("tests.rs", 500)
        self.commit()
        self.assertIn("::warning::", self.ci(base, self.sha("HEAD")))
        self.write("code.rs", 401)
        self.commit()
        self.assertIn("::error::", self.ci(base, self.sha("HEAD"), ok=False))

    def test_ci_rejects_missing_event_commits(self):
        for base in ("", "0" * 40):
            with self.subTest(base=base):
                self.assertIn("::error::", self.ci(base, self.sha("HEAD"), ok=False))
