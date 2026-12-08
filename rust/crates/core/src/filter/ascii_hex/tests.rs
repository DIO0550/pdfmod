use super::{decode, AsciiHexError};

#[test]
fn decodes_hex_digit_pairs_including_non_text_bytes() {
    assert_eq!(decode(b"48656C6C6F>", 5).unwrap(), b"Hello");
    assert_eq!(
        decode(b"00aBcDeFfF>", 5).unwrap(),
        [0, 0xab, 0xcd, 0xef, 0xff]
    );
}

#[test]
fn ignores_all_six_pdf_whitespace_bytes_even_within_a_pair() {
    assert_eq!(decode(b"\x004\t1\n4\x0c2\r >", 2).unwrap(), b"AB");
}

#[test]
fn pads_an_odd_digit_on_the_right_at_the_end_marker() {
    assert_eq!(decode(b"41 f \n>", 2).unwrap(), [b'A', 0xf0]);
}

#[test]
fn stops_at_the_first_end_marker_and_accepts_empty_output() {
    assert_eq!(decode(b"41>G", 1).unwrap(), b"A");
    assert!(decode(b" \n>42", 0).unwrap().is_empty());
}

#[test]
fn rejects_missing_end_marker_even_with_complete_pairs() {
    for input in [b"".as_slice(), b"41 ", b"41f"] {
        assert_eq!(decode(input, 2), Err(AsciiHexError::MissingEndMarker));
    }
}

#[test]
fn rejects_non_hex_bytes_including_an_opening_delimiter_and_vertical_tab() {
    for (input, invalid) in [
        (b"41G>".as_slice(), b'G'),
        (b"<41>", b'<'),
        (b"4\x0b1>", 0x0b),
    ] {
        assert_eq!(decode(input, 2), Err(AsciiHexError::InvalidByte(invalid)));
    }
}

#[test]
fn enforces_the_output_limit_for_both_complete_and_padded_bytes() {
    assert_eq!(
        decode(b"41>", 0),
        Err(AsciiHexError::OutputLimitExceeded { limit: 0 })
    );
    assert_eq!(
        decode(b"41f>", 1),
        Err(AsciiHexError::OutputLimitExceeded { limit: 1 })
    );
}

#[test]
fn keeps_output_capacity_within_the_stage_limit_when_growing() {
    // 65 バイト目で容量 64 → 128 の通常拡張が起こる位置に上限 100 を置く。
    let limit = 100;
    for suffix in [b"41>".as_slice(), b"4>"] {
        let mut input = b"41".repeat(64);
        input.extend_from_slice(suffix);

        let decoded = decode(&input, limit).unwrap();
        assert_eq!(decoded.len(), 65);
        assert!(decoded.capacity() <= limit);
    }

    // 最初の確保も、既定の初期容量より小さい上限に従う。
    let decoded = decode(b"41>", 1).unwrap();
    assert_eq!(decoded, b"A");
    assert_eq!(decoded.capacity(), 1);
}
