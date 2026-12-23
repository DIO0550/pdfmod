use super::*;

#[test]
fn reads_single_stream_only_when_requested_and_shares_cached_object() {
    let mut pdf = PdfFixture::one_page("/Contents 4 0 R");
    pdf.object("<< /Length 1 >>\nstream\nq\nendstream");
    let data = pdf.finish("");
    let mut document = PdfDocument::open(&data).unwrap();
    let page = document.page(0.into()).unwrap().unwrap();
    assert_eq!(page.contents().unwrap().kind(), ObjectKind::Reference);
    let streams = document.content_streams(&page).unwrap();
    assert_eq!(streams.len(), 1);
    assert_eq!(streams[0].as_stream().unwrap().data(), b"q");
    let again = document.content_streams(&page).unwrap();
    assert!(Rc::ptr_eq(&streams[0], &again[0]));
}

#[test]
fn reads_direct_or_indirect_arrays_in_order_without_concatenating() {
    for contents in ["[4 0 R 5 0 R]", "6 0 R"] {
        let mut pdf = PdfFixture::one_page(&format!("/Contents {contents}"));
        pdf.object("<< /Length 1 >>\nstream\nq\nendstream");
        pdf.object("<< /Length 1 >>\nstream\nQ\nendstream");
        pdf.object("[4 0 R 5 0 R]");
        let data = pdf.finish("");
        let mut document = PdfDocument::open(&data).unwrap();
        let page = document.page(0.into()).unwrap().unwrap();
        let streams = document.content_streams(&page).unwrap();
        let bytes: Vec<_> = streams
            .iter()
            .map(|object| object.as_stream().unwrap().data())
            .collect();
        assert_eq!(bytes, vec![b"q".as_slice(), b"Q".as_slice()]);
    }
}

#[test]
fn absent_null_and_empty_contents_produce_no_streams() {
    for contents in ["", "/Contents null", "/Contents []", "/Contents 4 0 R"] {
        let mut pdf = PdfFixture::one_page(contents);
        pdf.object("null");
        let data = pdf.finish("");
        let mut document = PdfDocument::open(&data).unwrap();
        let page = document.page(0.into()).unwrap().unwrap();
        assert!(document.content_streams(&page).unwrap().is_empty());
    }
}

#[test]
fn leaves_filtered_streams_encoded() {
    let mut pdf = PdfFixture::one_page("/Contents 4 0 R");
    // 意図的にzlibとして不正なデータを使い、この層で展開していないことを確認する。
    pdf.object("<< /Length 3 /Filter /FlateDecode >>\nstream\nabc\nendstream");
    let data = pdf.finish("");
    let mut document = PdfDocument::open(&data).unwrap();
    let page = document.page(0.into()).unwrap().unwrap();
    let streams = document.content_streams(&page).unwrap();
    let stream = streams[0].as_stream().unwrap();
    assert_eq!(stream.data(), b"abc");
    assert!(stream.dictionary().get(b"Filter".as_slice()).is_some());
}

#[test]
fn reports_invalid_contents_and_array_element_positions() {
    for (contents, index, actual) in [
        ("/Contents 42", None, ObjectKind::Integer),
        ("/Contents [4 0 R null]", Some(1), ObjectKind::Null),
        ("/Contents [4 0 R [5 0 R]]", Some(1), ObjectKind::Array),
        ("/Contents [99 0 R]", Some(0), ObjectKind::Null),
    ] {
        let mut pdf = PdfFixture::one_page(contents);
        pdf.object("<< /Length 1 >>\nstream\nq\nendstream");
        let data = pdf.finish("");
        let mut document = PdfDocument::open(&data).unwrap();
        let page = document.page(0.into()).unwrap().unwrap();
        assert_eq!(
            document.content_streams(&page).unwrap_err(),
            DocumentError::InvalidContents {
                page: page.reference().target(),
                index,
                actual,
            }
        );
    }
}

#[test]
fn reads_page_contents_after_preserving_an_image_xobject() {
    use crate::byte_offset::ByteOffset;
    use crate::filter::chain::{FilterChain, FilterOutput, ImageEncoding};

    let mut pdf = PdfFixture::one_page("/Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R");
    // 1 行の白い画素を Group 4 で符号化し、ASCIIHex で格納する。
    pdf.object(
        "<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray
        /BitsPerComponent 1 /Length 3 /Filter [/ASCIIHexDecode /CCITTFaxDecode]
        /DecodeParms [null << /K -1 /Columns 1 /Rows 1 /EndOfBlock false >>] >>
stream
80>
endstream",
    );
    pdf.object("<< /Length 10 >>\nstream\nq /Im Do Q\nendstream");
    let data = pdf.finish("");
    let mut document = PdfDocument::open(&data).unwrap();
    let page = document.page(0.into()).unwrap().unwrap();
    let images = page
        .resources()
        .get(b"XObject".as_slice())
        .unwrap()
        .as_dictionary()
        .unwrap();
    let reference = images
        .get(b"Im".as_slice())
        .unwrap()
        .as_reference()
        .unwrap();
    let object = document.resolve(reference).unwrap();
    let image = object.as_stream().unwrap();
    let chain = FilterChain::from_dictionary(image.dictionary()).unwrap();
    let output = chain
        .decode_or_preserve_image(image.data(), ByteOffset::new(0), 1)
        .unwrap();
    assert!(
        matches!(output, FilterOutput::Image { encoding: ImageEncoding::CcittFax, data, .. } if data.as_ref() == [0x80])
    );
    let streams = document.content_streams(&page).unwrap();
    assert_eq!(streams[0].as_stream().unwrap().data(), b"q /Im Do Q");
}
