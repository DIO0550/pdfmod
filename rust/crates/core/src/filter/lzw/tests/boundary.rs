use super::*;

fn pack(groups: &[(u32, &[u16])]) -> Vec<u8> {
    // 符号幅は入力側で明示する。デコーダの切替処理は使わない。
    let mut bytes = Vec::new();
    let mut offset = 0;
    for &(width, codes) in groups {
        for &code in codes {
            assert!(u32::from(code) < 1 << width);
            for shift in (0..width).rev() {
                if offset == 0 {
                    bytes.push(0);
                }
                let bit = u8::try_from((code >> shift) & 1).unwrap();
                *bytes.last_mut().unwrap() |= bit << (7 - offset);
                offset = (offset + 1) % 8;
            }
        }
    }
    bytes
}

#[test]
fn grows_width_at_each_boundary_in_both_modes() {
    let a = u16::from(b'A');
    for (early_change, nine_bit_literals) in
        [(EarlyChange::Early, 254), (EarlyChange::Standard, 255)]
    {
        let start = [vec![CLEAR_TABLE], vec![a; nine_bit_literals]].concat();
        let ten = vec![a; 512];
        let eleven = vec![a; 1024];

        // 切り替わった直後の EOD も、新しい幅で読まなければならない。
        for (groups, output_len) in [
            (vec![(9, start.as_slice()), (10, &[EOD])], nine_bit_literals),
            (
                vec![(9, start.as_slice()), (10, &ten), (11, &[EOD])],
                nine_bit_literals + 512,
            ),
            (
                vec![
                    (9, start.as_slice()),
                    (10, &ten),
                    (11, &eleven),
                    (12, &[EOD]),
                ],
                nine_bit_literals + 512 + 1024,
            ),
        ] {
            assert_eq!(
                decode(&pack(&groups), early_change, output_len).unwrap(),
                vec![b'A'; output_len]
            );
        }

        let other_mode = match early_change {
            EarlyChange::Early => EarlyChange::Standard,
            EarlyChange::Standard => EarlyChange::Early,
        };
        let input = pack(&[(9, &start), (10, &[EOD])]);
        assert!(decode(&input, other_mode, nine_bit_literals).is_err());
    }
}

#[test]
fn keeps_all_dictionary_codes_until_explicit_clear() {
    let a = u16::from(b'A');
    let start = [vec![CLEAR_TABLE], vec![a; 254]].concat();
    let mut twelve = vec![a; 2049];
    twelve.extend([4095, a, 4095, CLEAR_TABLE]);
    let input = pack(&[
        (9, &start),
        (10, &vec![a; 512]),
        (11, &vec![a; 1024]),
        (12, &twelve),
        (9, &[u16::from(b'B'), 258, EOD]),
    ]);

    // 3839 個の A で 4095 まで埋める。同じ登録済み符号を2回使い、その間にも A を読む。
    let mut expected = vec![b'A'; 3839 + 5];
    expected.extend_from_slice(b"BBB");
    assert_eq!(
        decode(&input, EarlyChange::Early, expected.len()).unwrap(),
        expected
    );
}

#[test]
fn enforces_output_limit_including_the_extra_kwkwk_byte() {
    // ClearTable, A, AA (258, KwKwK), EOD.
    let input = b"\x80\x10\x60\x50\x10";
    assert_eq!(decode(input, EarlyChange::Early, 3).unwrap(), b"AAA");
    assert_eq!(
        decode(input, EarlyChange::Early, 2),
        Err(LzwError::OutputLimitExceeded { limit: 2 })
    );
    assert_eq!(
        decode(&pack(&[(9, &[CLEAR_TABLE, EOD])]), EarlyChange::Early, 0),
        Ok(vec![])
    );
}

#[test]
fn reads_width_from_pdf_decode_params_and_defaults_to_early_change() {
    use crate::byte_offset::ByteOffset;
    use crate::filter::chain::FilterChain;
    use crate::object::pdf_object::PdfObject;
    use crate::parser::Parser;

    for (dict, nine_bit_literals) in [
        (b"<< /Filter /LZWDecode >>".as_slice(), 254),
        (
            b"<< /Filter /LZWDecode /DecodeParms << /EarlyChange 1 >> >>",
            254,
        ),
        (
            b"<< /Filter /LZWDecode /DecodeParms << /EarlyChange 0 >> >>",
            255,
        ),
    ] {
        let PdfObject::Dictionary(dict) = Parser::new(dict).parse_object().unwrap() else {
            panic!("expected a stream dictionary");
        };
        let start = [vec![CLEAR_TABLE], vec![65; nine_bit_literals]].concat();
        let input = pack(&[(9, &start), (10, &[EOD])]);
        assert_eq!(
            FilterChain::from_dictionary(&dict)
                .unwrap()
                .decode(&input, ByteOffset::new(0), nine_bit_literals)
                .unwrap()
                .as_ref(),
            vec![b'A'; nine_bit_literals]
        );
    }
}
