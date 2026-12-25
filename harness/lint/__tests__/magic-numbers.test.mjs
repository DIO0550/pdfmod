import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const directive = /^(?:oxlint|eslint)-disable(?:-next-line|-line)?\b/;

function suppressesMagicNumbers(comment) {
  const text = comment.trim();
  if (!directive.test(text)) {
    return false;
  }

  const rules = text.replace(directive, "").split(/\s*--/)[0].trim();
  return !rules || /\bno-magic-numbers\b/.test(rules);
}

// Oxlint 自身の診断は全ルール無効化の影響を受けるため、コメントを独立して調べる。
function findSuppressions(path, source) {
  const lines = new Set();
  if (!source.includes("lint-disable")) {
    return lines;
  }

  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  function inspect(start, end, kind) {
    const closing = kind === ts.SyntaxKind.MultiLineCommentTrivia ? 2 : 0;
    if (suppressesMagicNumbers(source.slice(start + 2, end - closing))) {
      lines.add(file.getLineAndCharacterOfPosition(start).line + 1);
    }
  }
  function visit(node) {
    // 親の SyntaxList も JSX の表示文字列と同じ位置から始まるため、トークンだけを調べる。
    if (!ts.isToken(node)) {
      node.getChildren(file).forEach(visit);
      return;
    }
    if (ts.isJsxText(node)) {
      return;
    }

    const pos = node.getFullStart();
    ts.forEachLeadingCommentRange(source, pos, inspect);
    ts.forEachTrailingCommentRange(source, pos, inspect);
  }
  visit(file);
  return lines;
}

test("個別指定・一括指定・行末・次行の抑制を検出し、文字列や別ルールを区別する", () => {
  const sample = [
    "/* oxlint-disable no-console, no-magic-numbers -- 理由 */",
    "const a = 0; // eslint-disable-line",
    "// oxlint-disable-next-line -- 理由",
    "const b = '/* eslint-disable */';",
    "/* eslint-disable no-console */",
    "/*eslint-disable*/",
    "const c = 1; /* oxlint-disable-line eslint/no-magic-numbers */",
  ].join("\n");
  const expected = { block: 1, end: 2, next: 3, all: 6, qualified: 7 };
  assert.deepEqual(
    findSuppressions("sample.ts", sample),
    new Set(Object.values(expected)),
  );
});

test("JSX の表示文字列は無視し、式の中の抑制コメントだけを検出する", () => {
  const sample = [
    "const text = <div>/* oxlint-disable */</div>;",
    "const comment = <div>{/* oxlint-disable */}</div>;",
  ].join("\n");
  assert.deepEqual(findSuppressions("sample.tsx", sample), new Set([2]));
});

function findViolations(paths) {
  return paths
    .filter((path) => /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/.test(path))
    .filter((path) => lstatSync(path).isFile())
    .flatMap((path) =>
      [...findSuppressions(path, readFileSync(path, "utf8"))].map(
        (line) => `${path}:${line}`,
      ),
    );
}

test("リンク切れのソースは読み込まず、通常ファイルの抑制を報告する", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "pdfmod-links-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const link = join(cwd, "link.ts");
  const file = join(cwd, "source.ts");
  symlinkSync("missing.ts", link);
  writeFileSync(file, "/* oxlint-disable */");

  assert.deepEqual(findViolations([link, file]), [`${file}:1`]);
});

test("追跡中の実装とテストでは no-magic-numbers を抑制しない", () => {
  const paths = execFileSync("git", ["ls-files", "-z"], {
    encoding: "utf8",
  }).split("\0");
  assert.deepEqual(findViolations(paths), []);
});

test("実装・テスト・型テストの数値リテラルは Oxlint のエラーになる", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "pdfmod-magic-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const paths = [
    "packages/core/src/pdf/index.ts",
    "packages/core/src/pdf/__tests__/example.test.ts",
    "packages/core/src/pdf/__tests__/example.test-d.ts",
    "packages/react/src/view.spec.tsx",
    "packages/react/src/view.test.tsx",
    "packages/react/src/view.spec.ts",
  ];
  for (const file of [".oxlintrc.json", "harness/lint/dependencies.mjs"]) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    copyFileSync(file, join(cwd, file));
  }
  for (const file of paths) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(
      join(cwd, file),
      "export const area = (width: number): number => width * 37;",
    );
  }
  const cli = join(process.cwd(), "node_modules/oxlint/bin/oxlint");
  const result = spawnSync(process.execPath, [cli, "--format", "json", "."], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  const errors = JSON.parse(result.stdout).diagnostics.filter(
    (d) => d.code === "eslint(no-magic-numbers)" && d.severity === "error",
  );
  assert.deepEqual(
    errors.map((d) => d.filename.split(sep).join("/")).sort(),
    paths.sort(),
  );
});
