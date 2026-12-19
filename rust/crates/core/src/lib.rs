//! # pdfmod-core
//!
//! PDF 処理エンジン（pdfmod の Rust 実装）。
//! ISO 32000-1:2008 (PDF 1.7) および ISO 32000-2:2020 (PDF 2.0) 準拠を目標とする。
//!
//! ## 設計方針
//!
//! - **外部 crate 依存ゼロ**。Rust 標準ライブラリ (`std`) のみを使う。
//! - **`Result` / `Option` は std のものをそのまま使う**（汎用のクローンを自作しない）。
//!   ドメイン固有の状態を型で表す判別可能 enum（`XRefEntry` / `LexOutcome` など）は推奨する。
//!   エラーに「実際に来た型」を載せる用途も、文字列ラベルではなくデータを持たない判別 enum
//!   （`ObjectKind` / `TokenKind`）で表す。網羅 match が書け、実在しないラベルを混入させられない。
//!
//! [`PdfDocument`] は借用バイト列から文書を開き、[`PdfPage`] の属性を必要時に解決する入口。
//! `catalog` / `page_tree` / `document_info` は文書構造、`resolver` は間接参照の遅延解決を提供する。
//! byte_offset / encrypt / error / file / filter / lexer / object / parser / xref の各モジュールは実装済み。
//! `encrypt` は暗号化辞書（`/Encrypt`）の型表現、R2〜R6 の鍵導出・パスワード認証、
//! crypt filter に基づくオブジェクト復号鍵の選択を提供し、MD5・SHA-2・RC4・AES を内部に持つ。
//! PDF 読み込み時の復号は未実装。
//! `file` はヘッダ解析と startxref の末尾スキャンを提供する。
//! `filter` は ASCII85、ASCIIHex、Flate、LZW、RunLength の展開と Predictor（PNG / TIFF）の適用を提供する。
//! 最終段の DCT、JPX、CCITTFax、JBIG2 は符号化したまま利用側に渡せる。
//! `xref` は xref エントリとテーブルの表現に加え、従来型 xref テーブルと相互参照ストリームの解析、
//! トレイラの解析を提供する。
//! `/Prev` チェーン走査・オブジェクトストリーム内の参照解決にも対応する。

pub(crate) mod binary;
pub mod byte_offset;
pub mod catalog;
pub mod date;
pub mod document;
pub mod document_info;
pub mod encrypt;
pub mod error;
pub mod file;
pub mod filter;
pub mod geometry;
pub mod lexer;
pub mod object;
pub mod object_stream;
pub mod page_boxes;
pub mod page_tree;
pub mod parser;
pub mod text_string;
pub mod xref;

/// 間接オブジェクトの遅延解決。
pub mod resolver;

pub use document::{DocumentError, PdfDocument, PdfPage};
pub use page_tree::index::{PageIndex, PageNumber};
