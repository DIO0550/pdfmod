use super::*;

// JPEG の開始・終了マーカーだけ。画素への変換や画像の検証は利用側が行う。
static MARKERS: &[u8] = b"\xff\xd8\xff\xd9";

#[test]
fn borrows_image_bytes_and_preserves_each_encoding() {
    for (source, expected) in [
        (b"<< /Filter /DCTDecode >>".as_slice(), ImageEncoding::Dct),
        (
            b"<< /Filter [/JPXDecode] /DecodeParms [null] >>",
            ImageEncoding::Jpx,
        ),
        (b"<< /Filter /CCITTFaxDecode >>", ImageEncoding::CcittFax),
        (b"<< /Filter /JBIG2Decode >>", ImageEncoding::Jbig2),
    ] {
        let dict = dictionary(source);
        let chain = FilterChain::from_dictionary(&dict).unwrap();
        let FilterOutput::Image {
            encoding,
            data: Cow::Borrowed(bytes),
            params: None,
        } = chain
            .decode_or_preserve_image(MARKERS, ByteOffset::new(0), 0)
            .unwrap()
        else {
            panic!("expected borrowed image without parameters");
        };
        assert_eq!(encoding, expected);
        assert!(std::ptr::eq(bytes, MARKERS));
        // 完全な展開を要求する xref / ObjStm には画像を流さない。
        assert!(matches!(
            chain.decode(MARKERS, ByteOffset::new(0), 4),
            Err(FilterError::Stage {
                stage: 1,
                cause: FilterStageError::Unsupported,
                ..
            })
        ));
    }
}

#[test]
fn returns_original_image_dictionary_including_indirect_references() {
    let dict = dictionary(b"<< /Filter /JBIG2Decode /DecodeParms << /JBIG2Globals 9 0 R >> >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    let FilterOutput::Image {
        params: Some(params),
        ..
    } = chain
        .decode_or_preserve_image(b"data", ByteOffset::new(0), 4)
        .unwrap()
    else {
        panic!("expected image parameters");
    };
    let original = dict
        .get(b"DecodeParms".as_slice())
        .unwrap()
        .as_dictionary()
        .unwrap();
    assert!(std::ptr::eq(params, original));
    assert!(params
        .get(b"JBIG2Globals".as_slice())
        .unwrap()
        .as_reference()
        .is_some());
}

#[test]
fn inflates_only_the_prefix_and_keeps_dct_parameters() {
    let dict = dictionary(
        b"<< /Filter [/FlateDecode /DCTDecode] /DecodeParms [null << /ColorTransform 1 >>] >>",
    );
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    // zlib(MARKERS)
    let input = b"\x78\x9c\xfb\x7f\xe3\xff\x4d\x00\x09\x5f\x03\xb0";
    let FilterOutput::Image {
        encoding: ImageEncoding::Dct,
        data: Cow::Owned(bytes),
        params: Some(params),
    } = chain
        .decode_or_preserve_image(input, ByteOffset::new(0), 4)
        .unwrap()
    else {
        panic!("expected inflated JPEG and its parameters");
    };
    assert_eq!(bytes, MARKERS);
    assert_eq!(
        params.get(b"ColorTransform".as_slice()),
        Some(&PdfObject::from(1))
    );
    assert!(matches!(
        chain.decode_or_preserve_image(input, ByteOffset::new(0), 3),
        Err(FilterError::Stage {
            stage: 1,
            cause: FilterStageError::Flate(_),
            ..
        })
    ));
}

#[test]
fn rejects_nonfinal_images_in_order_even_before_another_image() {
    for source in [
        b"<< /Filter [/ASCIIHexDecode /DCTDecode /FlateDecode] >>".as_slice(),
        b"<< /Filter [/ASCIIHexDecode /DCTDecode /JPXDecode] >>",
    ] {
        let dict = dictionary(source);
        let chain = FilterChain::from_dictionary(&dict).unwrap();
        assert_eq!(
            chain
                .decode_or_preserve_image(b"41>", ByteOffset::new(0), 1)
                .unwrap_err(),
            FilterError::Stage {
                stage: 2,
                name: PdfName::from("DCTDecode"),
                cause: FilterStageError::ImageNotFinal
            }
        );
        assert!(matches!(
            chain.decode_or_preserve_image(b"Z>", ByteOffset::new(0), 1),
            Err(FilterError::Stage {
                stage: 1,
                cause: FilterStageError::AsciiHex(_),
                ..
            })
        ));
    }
}

#[test]
fn distinguishes_decoded_data_from_unknown_filters() {
    let dict = dictionary(b"<< /Filter /ASCIIHexDecode >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    assert!(
        matches!(chain.decode_or_preserve_image(b"41>", ByteOffset::new(0), 1).unwrap(),
        FilterOutput::Decoded(bytes) if bytes.as_ref() == b"A")
    );
    let dict = dictionary(b"<< /Filter /Other >>");
    let chain = FilterChain::from_dictionary(&dict).unwrap();
    assert!(matches!(
        chain.decode_or_preserve_image(b"data", ByteOffset::new(0), 4),
        Err(FilterError::Stage {
            cause: FilterStageError::Unsupported,
            ..
        })
    ));
}
