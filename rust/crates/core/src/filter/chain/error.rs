//! フィルタ辞書と各展開段のエラー。

use std::fmt;

use crate::filter::{error::FlateError, Ascii85Error, AsciiHexError, LzwError, RunLengthError};
use crate::object::name::PdfName;
use crate::object::object_kind::ObjectKind;

/// フィルタの展開段が失敗した理由。
///
/// 新しいフィルタのエラー種別が追加された場合、この列挙型を網羅する外部の
/// `match` には対応する分岐が必要です。
///
/// ```
/// use pdfmod_core::filter::chain::error::FilterStageError;
///
/// fn category(error: &FilterStageError) -> &'static str {
///     match error {
///         FilterStageError::Unsupported => "unsupported",
///         FilterStageError::ImageNotFinal => "image before another filter",
///         FilterStageError::Ascii85(_) => "ascii85",
///         FilterStageError::AsciiHex(_) => "asciihex",
///         FilterStageError::Flate(_) => "flate",
///         FilterStageError::OutputLimitExceeded { .. } => "stage limit",
///         FilterStageError::Lzw(_) => "lzw",
///         FilterStageError::RunLength(_) => "run length",
///         FilterStageError::Predictor(_) => "predictor",
///     }
/// }
/// assert_eq!(category(&FilterStageError::Unsupported), "unsupported");
/// ```
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FilterStageError {
    /// 該当フィルタを実装していない。
    Unsupported,
    /// 画像のデコード結果を次のフィルタに渡すことはできない。
    ImageNotFinal,
    /// ASCII85 の展開に失敗した。
    Ascii85(Ascii85Error),
    /// ASCIIHex の展開に失敗した。
    AsciiHex(AsciiHexError),
    /// zlib の展開または予測子の逆変換に失敗した。
    Flate(FlateError),
    /// LZW の設定または符号の展開に失敗した。
    Lzw(LzwError),
    /// RunLength の展開に失敗した。
    RunLength(RunLengthError),
    /// LZW 段で共通の予測子の設定または逆変換に失敗した。
    Predictor(FlateError),
    /// 展開段から戻った出力が上限を超えた。
    OutputLimitExceeded { limit: usize },
}

/// ストリームのフィルタ辞書、または展開処理のエラー。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FilterError {
    /// `/Filter` または配列要素の型が不正。
    InvalidFilterType(ObjectKind),
    /// `/DecodeParms` または配列要素の型が不正。
    InvalidDecodeParmsType(ObjectKind),
    /// フィルタと渡されたパラメータの要素数が一致しない。
    DecodeParmsCountMismatch { filters: usize, params: usize },
    /// 1 ストリームに指定されたフィルタ段数が上限を超える。
    TooManyStages { limit: usize, actual: usize },
    /// 指定された段の展開が失敗した。
    Stage {
        /// PDF の配列順を 1 から数えた段番号。
        stage: usize,
        /// 元の辞書にあったフィルタ名。
        name: PdfName,
        /// 該当段の失敗理由。
        cause: FilterStageError,
    },
}

impl fmt::Display for FilterError {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidFilterType(actual) => write!(out, "invalid /Filter type: {actual:?}"),
            Self::InvalidDecodeParmsType(actual) => {
                write!(out, "invalid /DecodeParms type: {actual:?}")
            }
            Self::DecodeParmsCountMismatch { filters, params } => {
                write!(
                    out,
                    "/Filter has {filters} entries but /DecodeParms has {params}"
                )
            }
            Self::TooManyStages { limit, actual } => {
                write!(out, "/Filter has {actual} stages (limit: {limit})")
            }
            Self::Stage { stage, name, cause } => {
                write!(out, "filter stage {stage} /")?;
                for &byte in name.as_bytes() {
                    for escaped in std::ascii::escape_default(byte) {
                        write!(out, "{}", char::from(escaped))?;
                    }
                }
                write!(out, ": {cause:?}")
            }
        }
    }
}

impl std::error::Error for FilterError {}
