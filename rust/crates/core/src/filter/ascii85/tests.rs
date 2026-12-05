use super::{decode, Ascii85Error};

#[test]
fn decodes_full_and_partial_groups_with_pdf_whitespace() {
    assert_eq!(
        decode(b"87cUR\x00\t\n\x0c\r DZ~>trailing", 5).unwrap(),
        b"Hello"
    );
    assert_eq!(decode(b"@:B~>", 2).unwrap(), b"ab");
    assert_eq!(decode(b"@:E^~>", 3).unwrap(), b"abc");
    assert_eq!(decode(b"~>", 0).unwrap(), b"");
}

#[test]
fn zero_groups_and_partial_groups_respect_output_limit() {
    assert_eq!(decode(b"z~>", 4).unwrap(), [0; 4]);
    assert_eq!(
        decode(b"z~>", 3),
        Err(Ascii85Error::OutputLimitExceeded { limit: 3 })
    );
    assert_eq!(
        decode(b"87cURDZ~>", 4),
        Err(Ascii85Error::OutputLimitExceeded { limit: 4 })
    );
}

#[test]
fn accepts_the_largest_four_byte_value_and_rejects_the_next_value() {
    assert_eq!(decode(b"s8W-!~>", 4).unwrap(), u32::MAX.to_be_bytes());
    assert_eq!(decode(b"s8W-\"~>", 4), Err(Ascii85Error::GroupOverflow));
}

#[test]
fn preserves_high_bytes_at_every_partial_group_length() {
    for (input, expected) in [
        (b"rr~>".as_slice(), b"\xff".as_slice()),
        (b"s8N~>", b"\xff\xff"),
        (b"s8W*~>", b"\xff\xff\xff"),
    ] {
        assert_eq!(decode(input, expected.len()).unwrap(), expected);
    }

    assert_eq!(decode(b"s8W-~>", 3), Err(Ascii85Error::GroupOverflow));
}

#[test]
fn rejects_malformed_groups_and_end_markers() {
    for (input, expected) in [
        (b"uuuuu~>".as_slice(), Ascii85Error::GroupOverflow),
        (b"uuuu~>", Ascii85Error::GroupOverflow),
        (b"!z~>", Ascii85Error::MisplacedZeroGroup),
        (b"!~>", Ascii85Error::IncompleteGroup),
        (b"v~>", Ascii85Error::InvalidByte(b'v')),
        (b"\x0b~>", Ascii85Error::InvalidByte(0x0b)),
        (b"z", Ascii85Error::MissingEndMarker),
        (b"~ >", Ascii85Error::MissingEndMarker),
    ] {
        assert_eq!(decode(input, 16), Err(expected), "input: {input:?}");
    }
}
