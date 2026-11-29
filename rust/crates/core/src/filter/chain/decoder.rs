//! 展開順とは独立した、各フィルタの選択とデコード。

use super::error::FilterStageError;
use crate::byte_offset::ByteOffset;
use crate::filter::ascii85;
use crate::filter::error::FlateError;
use crate::filter::flate::decode_zlib_bounded;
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

    fn flate_output(self, params: &PredictorParams) -> usize {
        if !params.algorithm().is_png() {
            return self.output;
        }
        // PNG の 1 行は復元前だけフィルタタグ 1 バイトを持つ。
        let row_bytes = params.row_bytes().as_usize();
        let complete_rows = self.output / row_bytes;
        let tagged_limit = self
            .output
            .saturating_sub(self.output % row_bytes)
            .saturating_add(complete_rows);
        self.intermediate.min(tagged_limit)
    }
}

pub(super) enum StageDecoder {
    Ascii85,
    Flate,
    Unsupported,
}

impl StageDecoder {
    pub(super) fn for_name(name: &PdfName) -> Self {
        match name.as_bytes() {
            b"ASCII85Decode" => Self::Ascii85,
            b"FlateDecode" => Self::Flate,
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
            Self::Flate => {
                Self::decode_flate(input, params, position, limits).map_err(FilterStageError::Flate)
            }
            Self::Unsupported => Err(FilterStageError::Unsupported),
        }
    }

    fn decode_flate(
        input: &[u8],
        params: Option<&PdfDictionary>,
        position: ByteOffset,
        limits: DecodeLimits,
    ) -> Result<Vec<u8>, FlateError> {
        let Some(params) = params else {
            return decode_zlib_bounded(input, limits.output());
        };
        let params = PredictorParams::from_dictionary(params, position)?;
        let inflated = decode_zlib_bounded(input, limits.flate_output(&params))?;
        if params.algorithm() == PredictorAlgorithm::None {
            return Ok(inflated);
        }
        decode_predictor(&inflated, &params, position)
    }
}
