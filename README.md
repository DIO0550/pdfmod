# pdfmod

## push 前に PR の大きさを確認する

Python 3 を使う。既存の Git フックがない場合、リポジトリのルートでクローンごとに一度だけ有効にする。

```bash
git config --local core.hooksPath harness/hooks
```

この設定はフックの参照先を一括で切り替える。別のフックを使っている場合は設定を変えず、
既存の pre-push から `harness/hooks/pre-push "$@"` に同じ標準入力を渡し、失敗を伝える。

| 実装・設定の追加行数と削除行数の合計 | 動作 |
| --- | --- |
| 200 行以下 | 通過 |
| 201〜400 行 | 警告して通過 |
| 401 行以上 | push を中止。責務ごとに PR を分割する |

送信先リモートの `main` と送信コミットの共通祖先から差分を取る。例えば最初に 250 行追加して
次に別の 160 行を追加すると、合計 410 行で止まる。コミットや push を分けても上限は変わらない。
複数ブランチのうち一つでも超過すれば push 全体を止める。タグとブランチ削除は検査しない。

次の変更は別集計する。実装ファイル内のテストは実装に含める。

- 文書は `docs/` 配下と `*.md`
- 生成物は `pnpm-lock.yaml`、`Cargo.lock` と `dist/`、`target/`、`coverage/` 配下
- テストは `__tests__/`、`tests/` 配下と `tests.rs`、`*.test.*`、`*.test-d.*`、`*.spec.*`
- バイナリはファイル数のみ

### PR を積み重ねる場合

親を先に push し、子の**送信先ブランチ名**に対して GitHub の PR と同じ比較先を設定する。
次の例では `feature/child` に切り替えた状態で、親からの追加分だけを確認する。

```bash
git fetch origin
git config --local branch.feature/child.prBase feature/parent
harness/hooks/pre-push --check
```

比較先を main に戻したら `git config --local --unset branch.feature/child.prBase` で設定を外す。
検査にはローカルのリモート追跡ブランチを使う。比較先が古い場合は fetch し、共通祖先がない場合は履歴も取得する。

`--check` は現在のブランチのコミット済み差分を origin に対して検査する。
GitHub API 経由の変更やフック未設定の環境では自動実行されないため、公開前にこのコマンドを実行する。

### GitHub Actions での検査

PR の作成・再オープン・更新時に `PR size check` が同じ基準で検査する。
GitHub API 経由でブランチを更新した場合も、PR があれば検査対象になる。
CI は PR の比較先と変更元のコミットを使う。親 PR に積む場合は GitHub 上でも親を比較先にする。

201〜400 行は警告付きで成功し、401 行以上または差分を取得できない場合は失敗する。
CI は push 後に実行される。失敗時にマージを禁止するには、マージ先のブランチルールで
`PR size check` を必須にする。
