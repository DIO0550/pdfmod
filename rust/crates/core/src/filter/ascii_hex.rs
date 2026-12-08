//! PDF `/ASCIIHexDecode` の展開（ISO 32000-1 §7.4.2）。

use crate::lexer::byte_kind::ByteKind;
use crate::lexer::byte_ops::{combine_pair, hex_value};

const INITIAL_OUTPUT_CAPACITY: usize = 8;

/// ASCIIHex 展開が失敗した理由。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AsciiHexError {
    /// 16 進数字でも PDF の空白でもないバイトを終端より前で読んだ。
    InvalidByte(u8),
    /// 終端の `>` を読む前に入力が尽きた。
    MissingEndMarker,
    /// 展開後のバイト数が上限を超える。
    OutputLimitExceeded { limit: usize },
    /// 指定した容量の出力バッファを確保できなかった。
    OutputAllocationFailed { requested_capacity: usize },
}

struct Output {
    bytes: Vec<u8>,
    limit: usize,
}

impl Output {
    fn push(&mut self, byte: u8) -> Result<(), AsciiHexError> {
        if self.bytes.len() >= self.limit {
            return Err(AsciiHexError::OutputLimitExceeded { limit: self.limit });
        }
        if self.bytes.len() == self.bytes.capacity() {
            self.grow()?;
        }
        self.bytes.push(byte);
        Ok(())
    }

    fn grow(&mut self) -> Result<(), AsciiHexError> {
        let requested_capacity = self
            .bytes
            .capacity()
            .saturating_mul(2)
            .max(INITIAL_OUTPUT_CAPACITY)
            .min(self.limit);
        let additional = requested_capacity.saturating_sub(self.bytes.len());

        // Vec に拡張を任せると、実際に書き込む長さが上限内でも容量が上限を超え得る。
        self.bytes
            .try_reserve_exact(additional)
            .map_err(|_| AsciiHexError::OutputAllocationFailed { requested_capacity })
    }
}

/// `>` で終わる ASCIIHex ストリームを `limit` バイトまで展開する。
/// 不正文字・終端欠落・出力上限超過・出力バッファの確保失敗はエラーを返す。
pub(super) fn decode(input: &[u8], limit: usize) -> Result<Vec<u8>, AsciiHexError> {
    let mut output = Output {
        bytes: Vec::new(),
        limit,
    };
    let mut high = None;

    for &byte in input {
        if byte == b'>' {
            if let Some(high) = high {
                output.push(combine_pair(high, 0))?;
            }
            return Ok(output.bytes);
        }
        if ByteKind::is_whitespace(byte) {
            continue;
        }

        let nibble = hex_value(byte).ok_or(AsciiHexError::InvalidByte(byte))?;
        match high.take() {
            Some(high) => output.push(combine_pair(high, nibble))?,
            None => high = Some(nibble),
        }
    }

    Err(AsciiHexError::MissingEndMarker)
}

#[cfg(test)]
mod tests;
