use super::*;

mod boundary;
mod malformed;

#[test]
fn expands_known_codes_in_msb_order() {
    // ClearTable, A, B, AB (258), ABA (260, KwKwK), EOD.
    let input = b"\x80\x10\x48\x50\x28\x24\x04";
    assert_eq!(decode(input, EarlyChange::Early, 7).unwrap(), b"ABABABA");
}

#[test]
fn clears_previous_phrase_without_realigning_bits() {
    // ClearTable, A, ClearTable, B, BB (258, KwKwK), EOD.
    let input = b"\x80\x10\x60\x04\x28\x14\x04";
    assert_eq!(decode(input, EarlyChange::Early, 4).unwrap(), b"ABBB");
}

#[test]
fn permits_no_initial_clear_and_ignores_data_after_eod() {
    // A, EOD, 非ゼロのパディングと余分なバイト。
    let input = b"\x20\xc0\x7f\xff";
    assert_eq!(decode(input, EarlyChange::Early, 1).unwrap(), b"A");
}
