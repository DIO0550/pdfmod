use super::*;
use crate::filter::error::FlateErrorKind;
use crate::filter::Ascii85Error;

const CASCADE: &[u8] = b"<< /Filter [/ASCII85Decode /FlateDecode] /DecodeParms [null << /Predictor 12 /Columns 4 >>] >>";
// ASCII85(zlib([0, b'a', b'b', b'c', b'd', 2, 0, 0, 0, 0])).
const DATA: &[u8] = b"Gar879M/&g@K6H0$^q*U~>";

#[test]
fn decodes_standalone_ascii85_and_reports_missing_end_marker() {
    let dict = dictionary(b"<< /Filter /ASCII85Decode >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();

    let decoded = chain.decode(b"87cURDZ~>", ByteOffset::new(0), 5).unwrap();
    assert_eq!(decoded.as_ref(), b"Hello");
    assert_eq!(
        chain.decode(b"87cURDZ", ByteOffset::new(0), 5).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            name: PdfName::from("ASCII85Decode"),
            cause: FilterStageError::Ascii85(Ascii85Error::MissingEndMarker),
        }
    );
}

#[test]
fn decodes_ascii85_then_flate_and_applies_only_second_stage_params() {
    let dict = dictionary(CASCADE);
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    let result = chain
        .decode_with_final_limit(DATA, ByteOffset::new(0), 32, 8)
        .unwrap();
    assert_eq!(result.as_ref(), b"abcdabcd");
}

#[test]
fn applies_bound_before_appending_first_stage_and_inflating_second_stage() {
    let dict = dictionary(CASCADE);
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    assert_eq!(
        chain.decode(DATA, ByteOffset::new(0), 2).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            name: PdfName::from("ASCII85Decode"),
            cause: FilterStageError::Ascii85(Ascii85Error::OutputLimitExceeded { limit: 2 }),
        }
    );
    assert!(matches!(
        chain.decode_with_final_limit(DATA, ByteOffset::new(0), 32, 4).unwrap_err(),
        FilterError::Stage {
            stage: 2,
            cause: FilterStageError::Flate(error),
            ..
        } if error.kind == FlateErrorKind::OutputLimitExceeded { limit: 5 }
    ));
}

#[test]
fn stops_at_unsupported_second_stage_and_preserves_its_name() {
    let dict = dictionary(b"<< /Filter [/ASCII85Decode /Unknown /FlateDecode] >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    let error = chain.decode(b"z~>", ByteOffset::new(0), 4).unwrap_err();
    assert_eq!(
        error,
        FilterError::Stage {
            stage: 2,
            name: PdfName::from("Unknown"),
            cause: FilterStageError::Unsupported,
        }
    );
    assert_eq!(error.to_string(), "filter stage 2 /Unknown: Unsupported");
    assert!(matches!(
        chain.decode(b"!~>", ByteOffset::new(0), 4).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            cause: FilterStageError::Ascii85(Ascii85Error::IncompleteGroup),
            ..
        }
    ));
}

#[test]
fn passes_input_through_without_allocating_when_no_filters_apply() {
    for input in [
        b"<< >>".as_slice(),
        b"<< /Filter null /DecodeParms null >>",
        b"<< /Filter [] >>",
    ] {
        let dict = dictionary(input);
        let chain = FilterChain::from_dictionary(&dict).unwrap();
        assert!(matches!(
            chain.decode(b"raw", ByteOffset::new(0), 0).unwrap(),
            Cow::Borrowed(b"raw")
        ));
        assert!(matches!(
            chain
                .decode_or_preserve_image(b"raw", ByteOffset::new(0), 0)
                .unwrap(),
            FilterOutput::Decoded(Cow::Borrowed(b"raw"))
        ));
    }
}

#[test]
fn can_replace_stage_decoder_without_changing_chain_order_or_limits() {
    let dict = dictionary(b"<< /Filter [/First /Second] /DecodeParms [null << /Columns 4 >>] >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    let mut called = 0;
    let error = FilterChain::decode_with(
        chain.stages(),
        b"raw",
        DecodeLimits::new(16, 4),
        std::convert::identity,
        |index, stage, input, limits| {
            called += 1;
            assert_eq!(index, called);
            if called == 1 {
                assert_eq!(stage.name().as_bytes(), b"First");
                assert_eq!(limits.output(), 16);
                assert_eq!(input, b"raw");
                assert!(stage.params().is_none());
                return Ok(b"first".to_vec());
            }
            assert_eq!(stage.name().as_bytes(), b"Second");
            assert_eq!(limits.output(), 4);
            assert_eq!(input, b"first");
            assert!(stage.params().unwrap().get(b"Columns".as_slice()).is_some());
            Ok(b"too long".to_vec())
        },
    )
    .unwrap_err();
    assert_eq!(called, 2);
    assert_eq!(
        error,
        FilterError::Stage {
            stage: 2,
            name: PdfName::from("Second"),
            cause: FilterStageError::OutputLimitExceeded { limit: 4 },
        }
    );
}

#[test]
fn png_row_tags_do_not_count_against_decoded_stage_output_limit() {
    let dict =
        dictionary(b"<< /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 4 >> >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    // zlib([0, b'a', b'b', b'c', b'd', 2, 0, 0, 0, 0]): Inflates to ten bytes across two tagged rows.
    let compressed = b"\x78\x9c\x63\x48\x4c\x4a\x4e\x61\x62\x00\x02\x00\x0b\x9a\x01\x8d";

    assert_eq!(
        chain
            .decode(compressed, ByteOffset::new(0), 8)
            .unwrap()
            .as_ref(),
        b"abcdabcd"
    );
    assert!(matches!(
        chain.decode(compressed, ByteOffset::new(0), 7).unwrap_err(),
        FilterError::Stage {
            stage: 1,
            cause: FilterStageError::Flate(error),
            ..
        } if error.kind == FlateErrorKind::OutputLimitExceeded { limit: 5 }
    ));
}
