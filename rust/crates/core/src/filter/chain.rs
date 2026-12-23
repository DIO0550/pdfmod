//! `/Filter` と `/DecodeParms` の対応付けと、配列順の展開（ISO 32000-1 §7.3.8, §7.4）。

mod decoder;
pub mod error;

use std::borrow::Cow;
use std::rc::Rc;

use crate::byte_offset::ByteOffset;
use crate::object::dictionary::PdfDictionary;
use crate::object::indirect_ref::IndirectRef;
use crate::object::name::PdfName;
use crate::object::pdf_object::PdfObject;

use decoder::{DecodeLimits, FilterKind};
use error::{FilterError, FilterStageError};

/// フィルタ出力の既定上限（段ごとに 100 MiB）。
pub const DEFAULT_STAGE_OUTPUT_LIMIT: usize = 100 * 1024 * 1024;

/// 1 ストリームの展開段数の上限。
pub const MAX_FILTER_STAGES: usize = 16;

/// 最終段のフィルタ名が示す画像の符号化方式。画像自体の妥当性は利用側で検証する。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageEncoding {
    /// `/DCTDecode`（JPEG）。
    Dct,
    /// `/JPXDecode`（JPEG 2000）。
    Jpx,
    /// `/CCITTFaxDecode`（CCITT Group 3 / 4）。
    CcittFax,
    /// `/JBIG2Decode`（JBIG2）。
    Jbig2,
}

/// すべての段を展開した結果と、最後の画像デコードを利用側に委ねる結果を区別する。
#[derive(Debug)]
pub enum FilterOutput<'input, 'dict> {
    /// フィルタがなければ入力を借用する。
    Decoded(Cow<'input, [u8]>),
    /// 最終段の画像フィルタを適用する直前の状態。
    Image {
        /// 利用側で選択するデコーダの種類。
        encoding: ImageEncoding,
        /// 単独なら入力を借用し、前段があればその展開結果を引き継ぐ。
        data: Cow<'input, [u8]>,
        /// 画像段の未解釈の辞書。省略または `null` なら `None`。
        params: Option<&'dict PdfDictionary>,
    },
}

/// 1 個のフィルタ名と、そのフィルタにだけ渡すパラメータ。
#[derive(Debug)]
pub struct FilterStage<'a> {
    name: &'a PdfName,
    kind: FilterKind,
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

    fn error_at(&self, index: usize, cause: FilterStageError) -> FilterError {
        FilterError::Stage {
            stage: index,
            name: self.name().clone(),
            cause,
        }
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
        Ok(Self {
            name,
            kind: FilterKind::for_name(name),
            params,
        })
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

    fn stages(&self) -> &[FilterStage<'a>] {
        match self {
            Self::Unfiltered => &[],
            Self::Name(stage) => std::slice::from_ref(stage),
            Self::Array(stages) => stages.as_slice(),
        }
    }

    /// 最終段が画像ならその手前まで展開し、符号化方式・バイト列・設定を返す。
    /// 中間の画像段、未知の名前、展開の失敗や上限超過は段番号付きのエラーになる。
    pub fn decode_or_preserve_image<'input>(
        &self,
        input: &'input [u8],
        position: ByteOffset,
        max_stage_output: usize,
    ) -> Result<FilterOutput<'input, 'a>, FilterError> {
        let Some((stage, prefix)) = self.stages().split_last() else {
            return Ok(FilterOutput::Decoded(Cow::Borrowed(input)));
        };
        let FilterKind::Image(encoding) = stage.kind else {
            return self
                .decode(input, position, max_stage_output)
                .map(FilterOutput::Decoded);
        };
        let data = self.decode_stages(
            prefix,
            input,
            position,
            DecodeLimits::new(max_stage_output, max_stage_output),
            |_| Ok(None),
            std::convert::identity,
        )?;
        Ok(FilterOutput::Image {
            encoding,
            data,
            params: stage.params(),
        })
    }

    /// 全段の展開が必要な場合に使う。画像の保持を許す場合は [`Self::decode_or_preserve_image`] を使う。
    /// フィルタがなければ入力を借用し、画像フィルタは最終段でもエラーにする。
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
        self.decode_with_resolver(
            input,
            position,
            max_stage_output,
            max_final_output,
            |_| Ok(None),
            std::convert::identity,
        )
    }

    /// ObjStm の Resolver を利用できるときだけ、LZW 段の EarlyChange 参照を解決する。
    pub(crate) fn decode_with_resolver<'input, E>(
        &self,
        input: &'input [u8],
        position: ByteOffset,
        max_stage_output: usize,
        max_final_output: usize,
        resolve: impl FnMut(IndirectRef) -> Result<Option<Rc<PdfObject>>, E>,
        map_filter_error: impl Fn(FilterError) -> E,
    ) -> Result<Cow<'input, [u8]>, E> {
        self.decode_stages(
            self.stages(),
            input,
            position,
            DecodeLimits::new(max_stage_output, max_final_output),
            resolve,
            map_filter_error,
        )
    }

    fn decode_stages<'input, E>(
        &self,
        stages: &[FilterStage<'a>],
        input: &'input [u8],
        position: ByteOffset,
        limits: DecodeLimits,
        mut resolve: impl FnMut(IndirectRef) -> Result<Option<Rc<PdfObject>>, E>,
        map_filter_error: impl Fn(FilterError) -> E,
    ) -> Result<Cow<'input, [u8]>, E> {
        Self::decode_with(
            stages,
            input,
            limits,
            &map_filter_error,
            |index, stage, data, limits| {
                // 画像段を取り分けた場合も、段の位置は元の /Filter で判定する。
                let decoder = stage
                    .kind
                    .decoder(index == self.stages().len())
                    .map_err(|cause| map_filter_error(stage.error_at(index, cause)))?;
                let params = stage.params();
                let resolved = match decoder.early_change_reference(params) {
                    Some(reference) => resolve(reference)?,
                    None => None,
                };
                decoder
                    .decode(data, params, position, limits, resolved.as_deref())
                    .map_err(|cause| map_filter_error(stage.error_at(index, cause)))
            },
        )
    }

    fn decode_with<'input, E>(
        stages: &[FilterStage<'a>],
        input: &'input [u8],
        limits: DecodeLimits,
        map_filter_error: impl Fn(FilterError) -> E,
        mut decode_stage: impl FnMut(usize, &FilterStage<'_>, &[u8], DecodeLimits) -> Result<Vec<u8>, E>,
    ) -> Result<Cow<'input, [u8]>, E> {
        let mut data = Cow::Borrowed(input);
        let mut stages = (1..).zip(stages).peekable();
        while let Some((index, stage)) = stages.next() {
            let limits = limits.for_stage(stages.peek().is_none());
            let output = decode_stage(index, stage, &data, limits)?;
            if output.len() > limits.output() {
                let cause = FilterStageError::OutputLimitExceeded {
                    limit: limits.output(),
                };
                return Err(map_filter_error(stage.error_at(index, cause)));
            }
            data = Cow::Owned(output);
        }
        Ok(data)
    }
}

#[cfg(test)]
mod tests;
