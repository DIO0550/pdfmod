use super::*;
use crate::parser::Parser;

mod ascii_hex;
mod decode;
mod image;
mod lzw;
mod parse;

fn dictionary(bytes: &[u8]) -> PdfDictionary {
    let object = Parser::new(bytes)
        .parse_object()
        .expect("valid PDF dictionary");
    let PdfObject::Dictionary(dict) = object else {
        panic!("expected dictionary, got {object:?}");
    };
    dict
}
