---
name: harness-record
description: pdfmod のマージ後に外部レビュー、CI、手戻り、対策を PR ごとに記録する。記録専用 PR は除外する。
---

# マージ後に記録する

1. 元 PR のマージ日時と変更ファイルを確認し、最新の main から記録用ブランチを作る。既存の記録があれば重複作成しない。記録専用 PR は対象外。
2. `python3 harness/records/count.py --new 123` で GitHub CLI から情報を取得し `harness/records/pr-123.json` を作る。CLI が使えなければ GitHub で同じ情報を確認し、下の形式で作る。時刻はマージ時刻を使う。
3. 行コメント・レビュー本文・全体コメントをすべて調べ、再実行前の CI と手戻りも確認する。根拠への URL を残し、機密・文書データは除く。同じ原因の指摘が複数の場所にあれば、一番早く検出した場所を使って一つの ID にまとめる。
4. 計測済みかつ指摘なしなら `measured: true` と空配列。資料不足なら `false` と空配列で、理由と未確認の参照先を `evidence` に記す。計測できたら同じ記録を補完する。

以下は書式例。番号・日付・参照先は実際の値に置き換える。

```json
{
  "pr": 123,
  "mergedAt": "2026-01-02T00:00:00Z",
  "measured": true,
  "evidence": "確認したレビュー・CI・作業記録の参照先",
  "findings": [
    {"id":"ci-1","source":"ci","decision":"accepted","category":"type","cause":"型検査に設定ファイルが含まれない","evidence":"失敗した実行のURL","action":"対象に設定を含めた"}
  ],
  "interventions": []
}
```

検出元は `human`、`bot`、`ci`、事前に自分やフックが検出した `internal`。採否は `accepted`、`rejected`、`false-positive`。
実際に導入した再発防止策だけを `interventions` に記す。個別の修正や予定は含めない。

`python3 harness/records/count.py` で検査する。記録だけを別 PR とし、本文に元 PR への参照と確認範囲を書く。作成・マージは依頼範囲に従う。記録の追加と[改善](../harness-growth/SKILL.md)は別の変更にする。
