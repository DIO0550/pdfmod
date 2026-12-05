use super::*;

#[test]
fn rejects_missing_eod_even_if_literal_was_read() {
    // ClearTable, A, 6 ビットだけ残っている。
    assert_eq!(
        decode(b"\x80\x10\x40", EarlyChange::Early, 10),
        Err(LzwError::MissingEod { byte: 2 })
    );
    assert_eq!(
        decode(b"", EarlyChange::Early, 10),
        Err(LzwError::MissingEod { byte: 0 })
    );
}

#[test]
fn rejects_codes_beyond_next_and_dynamic_code_immediately_after_clear() {
    // ClearTable, A, 260 (次の登録番号は 258), EOD。
    assert_eq!(
        decode(b"\x80\x10\x60\x90\x10", EarlyChange::Early, 10),
        Err(LzwError::InvalidCode { code: 260, byte: 2 })
    );

    // ClearTable, 258 (直前の符号なし), EOD。
    assert_eq!(
        decode(b"\x80\x40\xa0\x20", EarlyChange::Early, 10),
        Err(LzwError::InvalidCode { code: 258, byte: 1 })
    );
}
