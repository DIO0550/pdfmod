import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test } from "node:test";

const allowed = {
  "core/src/index.ts": 'export * from "./document/index";',
  "core/src/document/index.ts": 'import "../xref/index";',
  "core/src/content-stream/index.ts": 'import "../document/index";',
  "core/src/xref/index.ts": 'import "../objects/index";',
  "core/src/objects/index.ts": 'import "../lexer/index";',
  "core/src/lexer/index.ts": 'import "../pdf/index";',
  "core/src/pdf/index.ts": 'import "../ext/index"; new TextDecoder();',
  "core/src/ext/index.ts": 'import "../utils/index";',
  "core/src/utils/__tests__/example.test.ts":
    'import "vitest"; import "../../pdf/index";',
  "core/src/objects/local.ts":
    "export const read = (document: string) => document;",
  "core/src/objects/type.ts": 'export type { T } from "./index";',
  "core/src/pdf/local-loader.ts":
    'export const call = (require: (value: string) => string) => require("value");',
  "core/src/pdf/nested-loader.ts":
    'const require = String; export const read = () => require("value");',
  "core/src/pdf/member.ts":
    "export const read = (client: { fetch: string }) => client.fetch;",
  "core/src/pdf/local-global.ts":
    "export const read = (globalThis: { fetch: string }) => globalThis.fetch;",
  "core/src/pdf/decoder.ts": "new globalThis.TextDecoder();",
  "react/src/view.tsx": "export const view = <><span>text</span></>;",
  "react/src/load.ts": 'globalThis.fetch("/");',
  "react/src/hooks/index.ts":
    'import "@pdfmod/core"; import "react"; fetch("/");',
};

const forbidden = {
  "core/src/utils/index.ts": 'import "../pdf/index";',
  "core/src/ext/deep/index.ts": 'import type { T } from "../../pdf/index";',
  "core/src/pdf/token/index.ts": 'export * from "../../objects/index";',
  "core/src/lexer/token/index.ts": 'export { T } from "../../objects/index";',
  "core/src/objects/parser/index.ts": 'import("../../xref/index");',
  "core/src/xref/table/index.ts": 'type T = import("../../document/index").T;',
  "core/src/pdf/alias.ts": 'import fs = require("fs");',
  "core/src/lexer/dynamic.ts": "import(`../objects/index`);",
  "core/src/lexer/computed.ts": "import(path);",
  "core/src/pdf/root.ts": 'import "../index";',
  "core/src/pdf/self.ts": 'import "@pdfmod/core";',
  "core/src/pdf/io.ts": 'require("node:fs");',
  "core/src/pdf/library.ts": 'import "react/jsx-runtime";',
  "core/src/pdf/ui.ts": 'import "@pdfmod/react";',
  "core/src/pdf/relative.ts": 'import "../../../react/src/index";',
  "core/src/pdf/fixture.ts": 'import "../utils/__tests__/example.test";',
  "core/src/pdf/unknown.ts": 'import "../other/index";',
  "core/src/utils/barrel.ts": 'import "../ext/../pdf/index";',
  "core/src/pdf/network.ts": 'fetch("/");',
  "core/src/pdf/dom.ts": 'document.createElement("div");',
  "core/src/pdf/global-fetch.ts": 'globalThis.fetch("/");',
  "core/src/pdf/global-dom.ts": 'globalThis.document.createElement("div");',
  "core/src/pdf/computed.ts": 'globalThis["fetch"]("/");',
  "core/src/pdf/template.ts": 'globalThis[`fetch`]("/");',
  "core/src/pdf/optional.ts": 'globalThis?.fetch("/");',
  "core/src/pdf/destructure.ts": "const { fetch: load } = globalThis;",
  "core/src/pdf/assignment.ts": "let load; ({ fetch: load } = globalThis);",
  "core/src/pdf/element.tsx": "export const view = <span>text</span>;",
  "core/src/pdf/fragment.tsx": "export const view = <>text</>;",
  "react/src/index.ts": 'export * from "@pdfmod/core/src/pdf/index";',
  "react/src/hooks/deep.ts": 'import "../../../core/src/pdf/index";',
};

test("Oxlint は許可した参照を通し、逆依存・パッケージ境界違反・core の入出力を拒否する", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "pdfmod-lint-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "harness/lint"), { recursive: true });
  for (const file of [".oxlintrc.json", "harness/lint/dependencies.mjs"]) {
    copyFileSync(file, join(cwd, file));
  }
  for (const [file, code] of Object.entries({ ...allowed, ...forbidden })) {
    const path = join(cwd, "packages", file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, code);
  }

  const cli = join(process.cwd(), "node_modules/oxlint/bin/oxlint");
  const result = spawnSync(
    process.execPath,
    [cli, "--format", "json", "packages"],
    {
      cwd,
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 1, result.stderr || result.stdout);
  const errors = JSON.parse(result.stdout).diagnostics.filter(
    (d) => d.severity === "error",
  );
  const files = errors.map((d) => d.filename.split(sep).join("/"));
  assert.deepEqual(
    files.sort(),
    Object.keys(forbidden)
      .map((f) => `packages/${f}`)
      .sort(),
  );
});
