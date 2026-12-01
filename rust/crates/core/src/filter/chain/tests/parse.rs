use super::*;
use crate::object::object_kind::ObjectKind;

#[test]
fn distinguishes_single_name_from_single_element_array() {
    let single = dictionary(b"<< /Filter /FlateDecode /DecodeParms << /Columns 4 >> >>");
    let array = dictionary(b"<< /Filter [/FlateDecode] /DecodeParms [null] >>");
    let FilterChain::Name(stage) = FilterChain::from_dictionary(&single).unwrap() else {
        panic!("expected filter name");
    };
    assert_eq!(stage.name().as_bytes(), b"FlateDecode");
    assert!(stage.params().unwrap().get(b"Columns".as_slice()).is_some());

    let FilterChain::Array(stages) = FilterChain::from_dictionary(&array).unwrap() else {
        panic!("expected filter array");
    };
    let stages = stages.as_slice();
    assert_eq!(stages.len(), 1);
    assert_eq!(stages[0].name().as_bytes(), b"FlateDecode");
    assert!(stages[0].params().is_none());
}

#[test]
fn rejects_different_filter_and_params_counts_without_broadcasting() {
    for (input, filters, params) in [
        (
            b"<< /Filter [/A /B] /DecodeParms [null] >>".as_slice(),
            2,
            1,
        ),
        (b"<< /Filter /A /DecodeParms [null null] >>", 1, 2),
        (b"<< /Filter [/A /B] /DecodeParms << /Columns 4 >> >>", 2, 1),
        (b"<< /DecodeParms << /Columns 4 >> >>", 0, 1),
        (b"<< /Filter /A /DecodeParms [] >>", 1, 0),
    ] {
        assert_eq!(
            FilterChain::from_dictionary(&dictionary(input)).unwrap_err(),
            FilterError::DecodeParmsCountMismatch { filters, params }
        );
    }
}

#[test]
fn rejects_invalid_entry_types() {
    for (input, expected) in [
        (
            b"<< /Filter [/A 3] >>".as_slice(),
            FilterError::InvalidFilterType(ObjectKind::Integer),
        ),
        (
            b"<< /Filter [/A /B] /DecodeParms [null /NotADict] >>",
            FilterError::InvalidDecodeParmsType(ObjectKind::Name),
        ),
    ] {
        assert_eq!(
            FilterChain::from_dictionary(&dictionary(input)).unwrap_err(),
            expected
        );
    }
}

#[test]
fn rejects_more_than_the_maximum_number_of_filters_in_the_dictionary() {
    let at_limit = format!(
        "<< /Filter [{}] >>",
        " /FlateDecode".repeat(MAX_FILTER_STAGES)
    );
    let dict = dictionary(at_limit.as_bytes());
    let FilterChain::Array(stages) = FilterChain::from_dictionary(&dict).unwrap() else {
        panic!("expected a filter array");
    };
    assert_eq!(stages.as_slice().len(), MAX_FILTER_STAGES);

    let actual = MAX_FILTER_STAGES + 1;
    let over_limit = format!("<< /Filter [{}] >>", " /FlateDecode".repeat(actual));
    let dict = dictionary(over_limit.as_bytes());
    assert_eq!(
        FilterChain::from_dictionary(&dict).unwrap_err(),
        FilterError::TooManyStages {
            limit: MAX_FILTER_STAGES,
            actual
        }
    );
}
