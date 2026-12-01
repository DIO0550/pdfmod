//! PDF ストリームフィルタ（`/Filter`）による復号を扱うモジュール。
//!
//! ISO 32000-1:2008 §7.4（`docs/specs/07_compression_filters.md`）に対応する。
//! `chain` が辞書を読み、ASCII85、Flate、LZW（Predictor を含む）を配列順に展開する。

mod ascii85;
pub use ascii85::Ascii85Error;

pub mod chain;
pub mod error;
pub mod flate;
pub mod predictor;

mod lzw;
pub use lzw::LzwError;
