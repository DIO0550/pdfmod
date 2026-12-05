use super::*;
use crate::filter::error::FlateErrorKind;
use crate::filter::LzwError;
use crate::object::object_kind::ObjectKind;

#[test]
fn applies_png_predictor_to_lzw_in_its_own_cascade_stage() {
    let dict = dictionary(
        b"<< /Filter [/ASCII85Decode /LZWDecode] /DecodeParms [null << /EarlyChange 0 /Predictor 12 /Columns 4 >>] >>",
    );
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    // ASCII85(LZW([0, a, b, c, d, 2, 0, 0, 0, 0])): 2 行、タグ込みで 10 バイト。
    let compressed = b"J,g!),8lRGz&.e~>";

    assert_eq!(
        chain
            .decode_with_final_limit(compressed, ByteOffset::new(0), 32, 8)
            .unwrap()
            .as_ref(),
        b"abcdabcd"
    );
    assert_eq!(
        chain
            .decode_with_final_limit(compressed, ByteOffset::new(0), 32, 7)
            .unwrap_err(),
        FilterError::Stage {
            stage: 2,
            name: PdfName::from("LZWDecode"),
            cause: FilterStageError::Lzw(LzwError::OutputLimitExceeded { limit: 5 }),
        }
    );
}

#[test]
fn validates_early_change_before_decoding() {
    for (dict, cause) in [
        (
            b"<< /Filter /LZWDecode /DecodeParms << /EarlyChange 2 >> >>".as_slice(),
            LzwError::InvalidEarlyChange { actual: 2 },
        ),
        (
            b"<< /Filter /LZWDecode /DecodeParms << /EarlyChange /No >> >>".as_slice(),
            LzwError::InvalidEarlyChangeType {
                actual: ObjectKind::Name,
            },
        ),
    ] {
        let dict = dictionary(dict);
        assert_eq!(
            FilterChain::from_dictionary(&dict)
                .unwrap()
                .decode(b"", ByteOffset::new(0), 20)
                .unwrap_err(),
            FilterError::Stage {
                stage: 1,
                name: PdfName::from("LZWDecode"),
                cause: FilterStageError::Lzw(cause),
            }
        );
    }
}

#[test]
fn distinguishes_predictor_failure_from_lzw_failure() {
    let dict = dictionary(b"<< /Filter /LZWDecode /DecodeParms << /Predictor 12 /Columns 3 >> >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();

    // ClearTable, 1, 3, 7, 0, EOD: 先頭値 1 は Sub タグ。
    let valid = b"\x80\x00\x40\x60\x70\x04\x04";
    assert_eq!(
        chain
            .decode(valid, ByteOffset::new(12), 3)
            .unwrap()
            .as_ref(),
        &[3, 10, 10]
    );
    // ClearTable, A, 0, 0, 0, EOD: 先頭値 65 は PNG フィルタタグになれない。
    let invalid = b"\x80\x10\x40\x00\x00\x04\x04";
    assert!(matches!(
        chain.decode(invalid, ByteOffset::new(12), 3).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            cause: FilterStageError::Predictor(error),
            ..
        } if error.kind == FlateErrorKind::InvalidPngFilterTag { actual: 65, row: 0 }
            && error.position == ByteOffset::new(12)
    ));
}

#[test]
fn rejects_unsupported_predictor_bit_depth_for_lzw() {
    let dict = dictionary(
        b"<< /Filter /LZWDecode /DecodeParms << /Predictor 12 /BitsPerComponent 1 /Columns 8 >> >>",
    );
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    let input = b"\x80\x00\x00\x10\x10"; // ClearTable, 0, 1, EOD.
    assert!(matches!(
        chain.decode(input, ByteOffset::new(0), 2).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            cause: FilterStageError::Predictor(error),
            ..
        } if error.kind == FlateErrorKind::UnsupportedBitsPerComponent { actual: 1 }
    ));
}
