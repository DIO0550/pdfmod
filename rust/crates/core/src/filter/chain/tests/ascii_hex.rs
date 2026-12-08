use super::*;
use crate::filter::AsciiHexError;

#[test]
fn decodes_ascii_hex_before_passing_binary_data_to_flate() {
    let dict = dictionary(b"<< /Filter [/ASCIIHexDecode /FlateDecode] >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    // "A" を格納した zlib ストリームを 16 進表記にしたもの。
    let input = b"7801010100FEFF4100420042>";

    let decoded = chain
        .decode_with_final_limit(input, ByteOffset::new(0), 12, 1)
        .unwrap();
    assert_eq!(decoded.as_ref(), b"A");
}

#[test]
fn reports_ascii_hex_failure_at_the_correct_stage() {
    let dict = dictionary(b"<< /Filter [/ASCIIHexDecode /ASCIIHexDecode] >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();

    // 第1段の出力は b"41"。第2段のデータには終端がない。
    assert_eq!(
        chain.decode(b"3431>", ByteOffset::new(0), 2).unwrap_err(),
        FilterError::Stage {
            stage: 2,
            name: PdfName::from("ASCIIHexDecode"),
            cause: FilterStageError::AsciiHex(AsciiHexError::MissingEndMarker),
        }
    );
}
