//! 展開順とは独立した、各フィルタの選択とデコード。

use super::error::FilterStageError;
use crate::byte_offset::ByteOffset;
use crate::filter::ascii85;
use crate::filter::error::FlateError;
use crate::filter::flate::decode_zlib_bounded;
use crate::filter::lzw::{self, EarlyChange};
use crate::filter::predictor::{decode_predictor, PredictorAlgorithm, PredictorParams};
use crate::object::dictionary::PdfDictionary;
use crate::object::name::PdfName;

#[derive(Clone, Copy)]
pub(super) struct DecodeLimits {
    intermediate: usize,
    output: usize,
}

impl DecodeLimits {
    pub(super) fn new(intermediate: usize, output: usize) -> Self {
        Self {
            intermediate,
            output: intermediate.min(output),
        }
    }

    pub(super) fn for_stage(self, is_final: bool) -> Self {
        if is_final {
            return self;
        }
        Self::new(self.intermediate, self.intermediate)
    }

    pub(super) fn output(self) -> usize {
        self.output
    }

    fn decompression_limit(self, params: &PredictorParams) -> usize {
        if !params.algorithm().is_png() {
            return self.output;
        }
        // 段の上限は復元結果に適用する。圧縮解除では収まる行数分のタグも許す。
        let row_bytes = params.row_bytes().as_usize();
        let complete_rows = self.output / row_bytes;
        complete_rows.saturating_mul(row_bytes.saturating_add(1))
    }

    fn decode_predictive(
        self,
        params: Option<&PdfDictionary>,
        position: ByteOffset,
        decompress: impl FnOnce(usize) -> Result<Vec<u8>, FilterStageError>,
        predictor_error: impl Fn(FlateError) -> FilterStageError,
    ) -> Result<Vec<u8>, FilterStageError> {
        let Some(params) = params else {
            return decompress(self.output);
        };
        let params =
            PredictorParams::from_dictionary(params, position).map_err(&predictor_error)?;
        let decoded = decompress(self.decompression_limit(&params))?;
        if params.algorithm() == PredictorAlgorithm::None {
            return Ok(decoded);
        }
        decode_predictor(&decoded, &params, position).map_err(predictor_error)
    }
}

pub(super) enum StageDecoder {
    Ascii85,
    Flate,
    Lzw,
    Unsupported,
}

impl StageDecoder {
    pub(super) fn for_name(name: &PdfName) -> Self {
        match name.as_bytes() {
            b"ASCII85Decode" => Self::Ascii85,
            b"FlateDecode" => Self::Flate,
            b"LZWDecode" => Self::Lzw,
            _ => Self::Unsupported,
        }
    }

    pub(super) fn decode(
        &self,
        input: &[u8],
        params: Option<&PdfDictionary>,
        position: ByteOffset,
        limits: DecodeLimits,
    ) -> Result<Vec<u8>, FilterStageError> {
        match self {
            Self::Ascii85 => {
                ascii85::decode(input, limits.output()).map_err(FilterStageError::Ascii85)
            }
            Self::Flate => limits.decode_predictive(
                params,
                position,
                |limit| decode_zlib_bounded(input, limit).map_err(FilterStageError::Flate),
                FilterStageError::Flate,
            ),
            Self::Lzw => {
                let early_change =
                    EarlyChange::from_params(params).map_err(FilterStageError::Lzw)?;
                limits.decode_predictive(
                    params,
                    position,
                    |limit| lzw::decode(input, early_change, limit).map_err(FilterStageError::Lzw),
                    FilterStageError::Predictor,
                )
            }
            Self::Unsupported => Err(FilterStageError::Unsupported),
        }
    }
}
