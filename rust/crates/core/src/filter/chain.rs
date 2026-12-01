//! `/Filter` と `/DecodeParms` の対応付けと、配列順の展開（ISO 32000-1 §7.3.8, §7.4）。

mod decoder;
pub mod error;

use std::borrow::Cow;

use crate::byte_offset::ByteOffset;
use crate::object::dictionary::PdfDictionary;
use crate::object::name::PdfName;
use crate::object::pdf_object::PdfObject;

use decoder::{DecodeLimits, StageDecoder};
use error::{FilterError, FilterStageError};

/// フィルタ出力の既定上限（段ごとに 100 MiB）。
pub const DEFAULT_STAGE_OUTPUT_LIMIT: usize = 100 * 1024 * 1024;

/// 1 ストリームの展開段数の上限。
pub const MAX_FILTER_STAGES: usize = 16;

/// 1 個のフィルタ名と、そのフィルタにだけ渡すパラメータ。
#[derive(Debug)]
pub struct FilterStage<'a> {
    name: &'a PdfName,
    params: Option<&'a PdfDictionary>,
}

impl<'a> FilterStage<'a> {
    /// ストリーム辞書のフィルタ名。
    pub fn name(&self) -> &'a PdfName {
        self.name
    }

    /// パラメータが省略または `null` なら `None`。
    pub fn params(&self) -> Option<&'a PdfDictionary> {
        self.params
    }

    fn from_object(
        filter: &'a PdfObject,
        params: Option<&'a PdfObject>,
    ) -> Result<Self, FilterError> {
        let PdfObject::Name(name) = filter else {
            return Err(FilterError::InvalidFilterType(filter.kind()));
        };
        let params = match params {
            None | Some(PdfObject::Null) => None,
            Some(PdfObject::Dictionary(dict)) => Some(dict),
            Some(other) => return Err(FilterError::InvalidDecodeParmsType(other.kind())),
        };
        Ok(Self { name, params })
    }
}

/// 元の配列順を保持する。要素数は [`MAX_FILTER_STAGES`] を超えない。
#[derive(Debug)]
pub struct FilterStages<'a>(Vec<FilterStage<'a>>);

impl<'a> FilterStages<'a> {
    /// 検証済みの段を宣言順で借用する。
    pub fn as_slice(&self) -> &[FilterStage<'a>] {
        self.0.as_slice()
    }
}

/// 元の `/Filter` の形式を保持する。各段の名前とパラメータは辞書から借用する。
#[derive(Debug)]
pub enum FilterChain<'a> {
    /// `/Filter` が省略または `null`。
    Unfiltered,
    /// `/Filter /Name`。
    Name(FilterStage<'a>),
    /// `/Filter [/Name ...]`。1 要素でも配列として扱う。
    Array(FilterStages<'a>),
}

impl<'a> FilterChain<'a> {
    /// 辞書値を展開順に対応付ける。値の型や段数が不正な場合はエラーを返す。
    pub fn from_dictionary(dict: &'a PdfDictionary) -> Result<Self, FilterError> {
        let params = dict.get(b"DecodeParms".as_slice());
        match dict.get(b"Filter".as_slice()) {
            None | Some(PdfObject::Null) => {
                Self::matching_params(params, 0)?;
                Ok(Self::Unfiltered)
            }
            Some(name @ PdfObject::Name(_)) => {
                let params = Self::matching_params(params, 1)?;
                FilterStage::from_object(name, params.first()).map(Self::Name)
            }
            Some(PdfObject::Array(filters)) => {
                let count = filters.len();
                if count > MAX_FILTER_STAGES {
                    return Err(FilterError::TooManyStages {
                        limit: MAX_FILTER_STAGES,
                        actual: count,
                    });
                }
                let params = Self::matching_params(params, count)?;
                let stages = filters
                    .iter()
                    .enumerate()
                    .map(|(i, filter)| FilterStage::from_object(filter, params.get(i)))
                    .collect::<Result<_, _>>()?;
                Ok(Self::Array(FilterStages(stages)))
            }
            Some(other) => Err(FilterError::InvalidFilterType(other.kind())),
        }
    }

    fn matching_params(
        params: Option<&PdfObject>,
        filter_count: usize,
    ) -> Result<&[PdfObject], FilterError> {
        let values = match params {
            None | Some(PdfObject::Null) => return Ok(&[]),
            Some(dict @ PdfObject::Dictionary(_)) => std::slice::from_ref(dict),
            Some(PdfObject::Array(values)) => values.as_slice(),
            Some(other) => return Err(FilterError::InvalidDecodeParmsType(other.kind())),
        };
        if filter_count != values.len() {
            return Err(FilterError::DecodeParmsCountMismatch {
                filters: filter_count,
                params: values.len(),
            });
        }
        Ok(values)
    }

    /// フィルタを配列順に適用する。フィルタがなければ入力を借用したまま返す。
    /// 未対応フィルタ・不正データ・段ごとの出力上限超過はエラーを返す。
    pub fn decode<'input>(
        &self,
        input: &'input [u8],
        position: ByteOffset,
        max_stage_output: usize,
    ) -> Result<Cow<'input, [u8]>, FilterError> {
        self.decode_with_final_limit(input, position, max_stage_output, max_stage_output)
    }

    pub(crate) fn decode_with_final_limit<'input>(
        &self,
        input: &'input [u8],
        position: ByteOffset,
        max_stage_output: usize,
        max_final_output: usize,
    ) -> Result<Cow<'input, [u8]>, FilterError> {
        self.decode_with(
            input,
            DecodeLimits::new(max_stage_output, max_final_output),
            |stage, data, limits| {
                StageDecoder::for_name(stage.name()).decode(data, stage.params(), position, limits)
            },
        )
    }

    fn decode_with<'input>(
        &self,
        input: &'input [u8],
        limits: DecodeLimits,
        mut decode_stage: impl FnMut(
            &FilterStage<'_>,
            &[u8],
            DecodeLimits,
        ) -> Result<Vec<u8>, FilterStageError>,
    ) -> Result<Cow<'input, [u8]>, FilterError> {
        let stages = match self {
            Self::Unfiltered => &[][..],
            Self::Name(stage) => std::slice::from_ref(stage),
            Self::Array(stages) => stages.as_slice(),
        };

        let mut data = Cow::Borrowed(input);
        let mut stages = (1..).zip(stages).peekable();
        while let Some((index, stage)) = stages.next() {
            let limits = limits.for_stage(stages.peek().is_none());
            let stage_error = |cause| FilterError::Stage {
                stage: index,
                name: stage.name().clone(),
                cause,
            };
            let output = decode_stage(stage, &data, limits).map_err(stage_error)?;
            if output.len() > limits.output() {
                return Err(stage_error(FilterStageError::OutputLimitExceeded {
                    limit: limits.output(),
                }));
            }
            data = Cow::Owned(output);
        }
        Ok(data)
    }
}

#[cfg(test)]
mod tests;
