# PDF仕様のHTML解説

PDF機能の実装に合わせて、仕様の読み方と実装の振る舞いを学べる解説を蓄積します。
仕様資料は [docs/specs](../specs/) を参照してください。

## 解説一覧

| テーマ | 解説する内容 | 関連する実装 |
| --- | --- | --- |
| [文書からページへ](document-api.html) | PdfDocument / PdfPage の入口、ページの継承属性、単一・配列のContents、遅延解決の範囲、実ページ数・警告・エラー | [Issue #674](https://github.com/DIO0550/pdfmod/issues/674) / `rust/crates/core/src/document.rs` / `rust/crates/core/src/document/` |
| [ドキュメントカタログ](document-catalog.html) | Root・Catalog・Pagesの関係、必須キー、バージョンの優先関係、表示設定、未解釈エントリの保持、位置付きエラー | [Issue #635](https://github.com/DIO0550/pdfmod/issues/635) / [PR #736](https://github.com/DIO0550/pdfmod/pull/736) の作成時点（`6c654ce`） |
| [ドキュメント情報辞書](document-info.html) | Info参照、6つのテキスト項目・2つの日付・Trapped、項目ごとの成功／不在／失敗、未知キー保持、間接参照とNull | [Issue #661](https://github.com/DIO0550/pdfmod/issues/661) / `rust/crates/core/src/document_info.rs` / `rust/crates/core/src/resolver/document_info.rs` |
| [ページツリーと属性の継承](page-tree.html) | Kids の文書順走査、Count・Type の検証、循環と共有の区別、型付きページ位置、Parent チェーンによる4属性の継承、無効値の回復、間接座標参照、回転の正規化と既定値 | [Issue #658](https://github.com/DIO0550/pdfmod/issues/658) / [Issue #659](https://github.com/DIO0550/pdfmod/issues/659) / [Issue #660](https://github.com/DIO0550/pdfmod/issues/660) / `rust/crates/core/src/page_tree.rs` / `rust/crates/core/src/resolver/page_attributes.rs` |
| [リソース辞書と属性継承](resources.html) | /Resourcesの継承・間接参照、Tf・Do・gsの名前解決、Formの入れ子実行と座標・クリップ、色空間の選択と成分数検証 | [Issue #684](https://github.com/DIO0550/pdfmod/issues/684) / [Issue #678](https://github.com/DIO0550/pdfmod/issues/678) / [Issue #668](https://github.com/DIO0550/pdfmod/issues/668) / [Issue #666](https://github.com/DIO0550/pdfmod/issues/666) / [Issue #665](https://github.com/DIO0550/pdfmod/issues/665) / [Issue #648](https://github.com/DIO0550/pdfmod/issues/648) / `packages/core/src/document/resources/` / `packages/core/src/content-stream/resources/` |
| [ページ矩形と境界ボックス](page-boxes.html) | 対角の正規化、5種のボックスの既定値、MediaBoxとの交差、不正入力と未解決参照の扱い | [Issue #636](https://github.com/DIO0550/pdfmod/issues/636) 実装版 |
| [テキスト文字列](text-strings.html) | PDFDocEncoding・UTF-16BE・UTF-8、BOM判定、未割当バイト、サロゲート、不正入力の拒否／置換、バイト列との型境界 | [Issue #637](https://github.com/DIO0550/pdfmod/issues/637) / `rust/crates/core/src/text_string.rs` |
| [日付文字列](date-format.html) | ISO 32000-1 / ISO 32000-2 構文、D: 接頭辞、階層的省略、タイムゾーン形式（' 区切り・Z）、うるう年・カレンダー厳格検証 | [Issue #638](https://github.com/DIO0550/pdfmod/issues/638) / `rust/crates/core/src/date.rs` |
| [字句トークンと描画命令の境界](token-layers.html) | 字句解析と演算子の再分類、LexicalTokenとContentStreamToken、巻き戻しと画像辞書の型境界、Operator.value、正常例・未知の命令・壊れた画像 | [Issue #308](https://github.com/DIO0550/pdfmod/issues/308) / `packages/core/src/pdf/types/token/index.ts` |
| [暗号化辞書](encryption-dictionary.html) | Standard の6組と方式ごとの型・生成処理、crypt filter と Identity、鍵長の単位正規化、符号なし権限、未対応辞書の保持、間接参照と解析の境界、旧形式のMD5とRC4、リビジョン6のSHA-2、AESのIV・パディング・権限ブロック、R2〜R4のファイル暗号鍵導出（[Rust](encryption-dictionary.html#legacy-file-key)・[TypeScript](encryption-dictionary.html#ts-legacy-file-key)）、[R5・R6のファイル暗号鍵と権限検証](encryption-dictionary.html#aes256-file-key)（[TypeScriptの例](encryption-dictionary.html#ts-aes256-file-key)）、[パスワード認証（Algorithm 6 / 7 / 11 / 12）と役割判定](encryption-dictionary.html#password-auth)、[オブジェクトの復号鍵と認証済みResolverへの適用（Algorithm 1 / 1.A）](encryption-dictionary.html#object-key)、[TypeScriptの暗号処理](encryption-dictionary.html#ts-crypto) | [Issue #651](https://github.com/DIO0550/pdfmod/issues/651) / [Issue #639](https://github.com/DIO0550/pdfmod/issues/639) / [Issue #640](https://github.com/DIO0550/pdfmod/issues/640) / [Issue #641](https://github.com/DIO0550/pdfmod/issues/641) / [Issue #642](https://github.com/DIO0550/pdfmod/issues/642) / [Issue #662](https://github.com/DIO0550/pdfmod/issues/662) / [Issue #671](https://github.com/DIO0550/pdfmod/issues/671) / [Issue #663](https://github.com/DIO0550/pdfmod/issues/663) / [Issue #672](https://github.com/DIO0550/pdfmod/issues/672) / [Issue #675](https://github.com/DIO0550/pdfmod/issues/675) / [Issue #676](https://github.com/DIO0550/pdfmod/issues/676) / [Issue #683](https://github.com/DIO0550/pdfmod/issues/683) / `packages/core/src/pdf/encryption/index.ts` / `rust/crates/core/src/encrypt/` / `rust/crates/core/src/resolver.rs` / [Issue #652](https://github.com/DIO0550/pdfmod/issues/652) / `packages/core/src/pdf/encryption/crypto/` |
| [拡張グラフィックス状態](ext-gstate.html) | gs の名前解決、各パラメータ、Font の辞書指定、透明度、q/Q、警告と回復 | [Issue #667](https://github.com/DIO0550/pdfmod/issues/667) / `packages/core/src/content-stream/ext-gstate/index.ts` |
| [パターンとシェーディング](patterns-shadings.html) | PatternType・ShadingType、着色と基底色、scn / SCN / sh、間接参照、Functionの未評価保持、警告と回復 | [Issue #677](https://github.com/DIO0550/pdfmod/issues/677) / `packages/core/src/content-stream/paint-resources/` / `packages/core/src/document/resources/pattern/` / `packages/core/src/document/resources/shading/` |
| [ストリームの多段フィルタ](stream-filter-chain.html) | /Filter の適用順、/DecodeParms の位置対応、ASCII85 と Flate のカスケード、段ごとのサイズ上限、[LZW の辞書と符号幅](stream-filter-chain.html#lzw)、[ASCII85 の末尾と数値境界](stream-filter-chain.html#ascii85)、[ASCIIHex の桁と終端](stream-filter-chain.html#asciihex)、[RunLength の長さバイト](stream-filter-chain.html#runlength)、[画像を符号化したまま渡す条件](stream-filter-chain.html#image) | [Issue #643](https://github.com/DIO0550/pdfmod/issues/643) / [Issue #644](https://github.com/DIO0550/pdfmod/issues/644) / [Issue #645](https://github.com/DIO0550/pdfmod/issues/645) / [Issue #646](https://github.com/DIO0550/pdfmod/issues/646) / [Issue #647](https://github.com/DIO0550/pdfmod/issues/647) / [Issue #664](https://github.com/DIO0550/pdfmod/issues/664) / `rust/crates/core/src/filter/chain.rs` / `rust/crates/core/src/filter/ascii_hex.rs` / `rust/crates/core/src/filter/run_length.rs` |

## 読み方

リポジトリを取得し、対象のHTMLファイルをブラウザで開いてください。GitHubのファイル画面ではHTMLのソースが表示されます。
各解説は単体で開け、本文・図・操作例はオフラインでも利用できます。

解説は仕様と仕組みの説明に集中し、出典・対象バージョンの節は設けません。実装との対応は上の一覧と関連PRで確認できます。

## 解説の作成・更新

[pdf-spec-guide スキル](../../.agents/skills/pdf-spec-guide/SKILL.md) に、作成手順・Web調査の制限（ユーザーの明示指示時のみ）・HTML/JavaScriptの安全確認・HTMLテンプレートをまとめています。
完成した解説はこのディレクトリへ置きます。同じテーマは既存解説を更新し、新しいテーマを追加したら上の一覧にも追記してください。

実行タイミングは [AGENTS.md](../../AGENTS.md#pdf仕様のhtml解説) を参照してください。
