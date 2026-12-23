//! 展開順とは独立した、各フィルタの選択とデコード。

use super::error::FilterStageError;
use super::ImageEncoding;
use crate::byte_offset::ByteOffset;
use crate::filter::ascii85;
use crate::filter::ascii_hex;
use crate::filter::error::FlateError;
use crate::filter::flate::decode_zlib_bounded;
use crate::filter::lzw::{self, EarlyChange};
use crate::filter::predictor::{decode_predictor, PredictorAlgorithm, PredictorParams};
use crate::filter::run_length;
use crate::object::dictionary::PdfDictionary;
use crate::object::indirect_ref::IndirectRef;
use crate::object::name::PdfName;
use crate::object::pdf_object::PdfObject;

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

#[derive(Debug)]
pub(super) enum StageDecoder {
    Ascii85,
    AsciiHex,
    Flate,
    Lzw,
    RunLength,
}

#[derive(Debug)]
pub(super) enum FilterKind {
    Decode(StageDecoder),
    Image(ImageEncoding),
    Unsupported,
}

impl FilterKind {
    pub(super) fn for_name(name: &PdfName) -> Self {
        match name.as_bytes() {
            b"ASCII85Decode" => Self::Decode(StageDecoder::Ascii85),
            b"ASCIIHexDecode" => Self::Decode(StageDecoder::AsciiHex),
            b"FlateDecode" => Self::Decode(StageDecoder::Flate),
            b"LZWDecode" => Self::Decode(StageDecoder::Lzw),
            b"RunLengthDecode" => Self::Decode(StageDecoder::RunLength),
            b"DCTDecode" => Self::Image(ImageEncoding::Dct),
            b"JPXDecode" => Self::Image(ImageEncoding::Jpx),
            b"CCITTFaxDecode" => Self::Image(ImageEncoding::CcittFax),
            b"JBIG2Decode" => Self::Image(ImageEncoding::Jbig2),
            _ => Self::Unsupported,
        }
    }

    pub(super) fn decoder(&self, is_final: bool) -> Result<&StageDecoder, FilterStageError> {
        match self {
            Self::Decode(decoder) => Ok(decoder),
            Self::Image(_) if !is_final => Err(FilterStageError::ImageNotFinal),
            Self::Image(_) | Self::Unsupported => Err(FilterStageError::Unsupported),
        }
    }
}

impl StageDecoder {
    pub(super) fn early_change_reference(
        &self,
        params: Option<&PdfDictionary>,
    ) -> Option<IndirectRef> {
        if !matches!(self, Self::Lzw) {
            return None;
        }
        Self::early_change_value(params).and_then(PdfObject::as_reference)
    }

    fn early_change_value(params: Option<&PdfDictionary>) -> Option<&PdfObject> {
        params?.get(b"EarlyChange".as_slice())
    }

    pub(super) fn decode(
        &self,
        input: &[u8],
        params: Option<&PdfDictionary>,
        position: ByteOffset,
        limits: DecodeLimits,
        resolved_early_change: Option<&PdfObject>,
    ) -> Result<Vec<u8>, FilterStageError> {
        match self {
            Self::Ascii85 => {
                ascii85::decode(input, limits.output()).map_err(FilterStageError::Ascii85)
            }
            Self::AsciiHex => {
                ascii_hex::decode(input, limits.output()).map_err(FilterStageError::AsciiHex)
            }
            Self::Flate => limits.decode_predictive(
                params,
                position,
                |limit| decode_zlib_bounded(input, limit).map_err(FilterStageError::Flate),
                FilterStageError::Flate,
            ),
            Self::Lzw => {
                let value = resolved_early_change.or_else(|| Self::early_change_value(params));
                let early_change = EarlyChange::from_value(value).map_err(FilterStageError::Lzw)?;
                limits.decode_predictive(
                    params,
                    position,
                    |limit| lzw::decode(input, early_change, limit).map_err(FilterStageError::Lzw),
                    FilterStageError::Predictor,
                )
            }
            Self::RunLength => {
                run_length::decode(input, limits.output()).map_err(FilterStageError::RunLength)
            }
        }
    }
}
