# AGENTS.md

**pdfmod** — React向けPDF編集ライブラリ。ISO 32000-1:2008 (PDF 1.7) / ISO 32000-2:2020 (PDF 2.0) 準拠を目標とする。

pnpm モノレポで `@pdfmod/core`（PDF処理エンジン）と `@pdfmod/react`（Reactコンポーネント）の2パッケージ。
`rust/crates/` に `std` のみの Rust 再実装（`pdfmod-core`）を持つ。仕様は `docs/specs/` を参照する。

## 規約（常時ロード）

実装は以下に**必ず**従う。`rust.md` 以外は `packages/` の TypeScript が対象。

- @rules/architecture.md — パッケージ構成・モジュールの公開API・ロジックの帰属先・依存方向
- @rules/coding.md — コンパニオンオブジェクト・Result / Option・型による境界・コメント
- @rules/naming.md — 命名
- @rules/testing.md — テスト配置・古典学派・assert の見方
- @rules/hooks.md — `@pdfmod/react` のフック設計
- @rules/components.md — `@pdfmod/react` のコンポーネント設計
- @rules/rust.md — Rust 実装（`rust/crates/`）

**規約に書いてあることをこのファイルへ写さない。** `AGENTS.md` + `rules/` は合計 800 行以内に保ち、
超えたら足す前に同量を削る（`wc -l AGENTS.md rules/*.md`）。

規約と衝突しうる変更（パッケージをまたぐ移動・既存モジュールの再配置）は、実装前に選択肢と根拠を示して確認する。

## PDF重要概念

- 座標原点は**左下**（1単位 = 1/72インチ）
- ページ属性（MediaBox、Resources）は親Pagesノードからの**継承** — 親チェーン走査が必要
- コンテンツストリームは**逆ポーランド記法（RPN）** — ループ・条件分岐・変数なし
- テキスト抽出には `/ToUnicode` CMAPが必須
- 圧縮: `/FlateDecode`（zlib）が最も一般的。フィルタは配列でカスケード可能

## PDF仕様のHTML解説

PDF機能の実装・仕様に関わる振る舞いの変更時は、[pdf-spec-guide](.agents/skills/pdf-spec-guide/SKILL.md) スキルを読み、同じPRで `docs/guides/` の解説を追加・更新する。
手順とHTMLテンプレートはスキル内で管理する。PDF仕様・解説に影響しない変更では実行不要。

## 実装の進め方

着手時は [implementation-flow](.agents/skills/implementation-flow/SKILL.md) で計画と独立した確認、実装、実操作、レビュー、最終照合を行う。

マージ後は [振り返り](.agents/skills/harness-record/SKILL.md) に記録し、再発を [改善手順](.agents/skills/harness-growth/SKILL.md) で評価する。

## PR本文

PR作成・本文更新時は [pull-request](.agents/skills/pull-request/SKILL.md) に従い、[共通テンプレート](.github/pull_request_template.md) に判断の根拠と検証結果を記載する。

## PRごとの解説

PR作成・振る舞いが変わるpush・reopen時は [PR解説の作成手順](docs/development/pr-explain.md) に従い、
コード抜粋付きの `explain.json` を作成・検証する。Actionsは差分の地図を生成し、Pages公開成功後にPRへリンクを載せる。
文章の解説は自動生成されない。検証後に公開手順を実行し、公開CIの結果を確認する。
「変更の経緯」はコミット要約だけで済ませず、各処理の入力・変更内容・結果・理由を差分行の `notes` で説明する。全コミット・変更ファイル・各差分の注釈を検査し、ブラウザで処理ごとの説明を確認する。
これはPDF仕様の `docs/guides/` の解説とは別であり、生成物はPRブランチへコミットしない。

## コミット

実装前に責務ごとの PR 分割を計画し、テストは対象の実装と一緒にする。
公開前は GitHub API 経由でも [変更量の検査](README.md) を `harness/hooks/pre-push --check` で行う。
上限を超えたら PR を分割し、依存する PR では親ブランチを比較先に設定して再検査する。

コミットする前に [commit](.agents/skills/commit/SKILL.md) スキルを読み、絵文字+タグ形式（`✨ [New Feature]:` 等）で書く。

## 開発スキル

TypeScript を変更する作業では、以下を **Skill ツールで実行**する（memory があっても省略せず最新版を読み込む）。
**スキルと `rules/` が食い違ったら `rules/` を優先し、その食い違いを報告する。**

`coding-standards`（コーディング中）/ `tdd`・`testing`（テスト作成時）/
`typescript-code-review-skill`（レビュー時）/ `typescript-performance-review-skill`（パフォーマンス確認時）

## Commands

ルートで `pnpm run` — `typecheck` / `test:run` / `test:types` / `lint` / `lint:fix` / `build` / `storybook`。

`rust/` では以下。後ろ2つは CI と同じで、**警告は残さない**。

```bash
cargo test
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
```
