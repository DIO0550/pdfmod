//! PDF の LZW 符号列を展開する（ISO 32000-1 §7.4.4）。

mod code_reader;
mod dictionary;

use crate::object::dictionary::PdfDictionary;
use crate::object::object_kind::ObjectKind;

use code_reader::CodeReader;
use dictionary::Dictionary;

const CLEAR_TABLE: u16 = 256;
const EOD: u16 = 257;

/// LZW のパラメータまたは圧縮データが不正。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LzwError {
    /// `/EarlyChange` が整数ではない。
    InvalidEarlyChangeType { actual: ObjectKind },
    /// `/EarlyChange` が 0 または 1 ではない。
    InvalidEarlyChange { actual: i64 },
    /// EOD より前に符号を読み切れなくなった。位置は圧縮入力からの相対値。
    MissingEod { byte: usize },
    /// 辞書に存在せず、直前の列からも復元できない符号。
    InvalidCode { code: u16, byte: usize },
    /// 展開結果が呼び出し側の上限を超える。
    OutputLimitExceeded { limit: usize },
}

#[derive(Clone, Copy)]
pub(super) enum EarlyChange {
    Standard,
    Early,
}

impl EarlyChange {
    pub(super) fn from_params(params: Option<&PdfDictionary>) -> Result<Self, LzwError> {
        let Some(value) = params.and_then(|dict| dict.get(b"EarlyChange".as_slice())) else {
            return Ok(Self::Early);
        };
        match value.as_integer() {
            Some(0) => Ok(Self::Standard),
            Some(1) => Ok(Self::Early),
            Some(actual) => Err(LzwError::InvalidEarlyChange { actual }),
            None => Err(LzwError::InvalidEarlyChangeType {
                actual: value.kind(),
            }),
        }
    }

    fn code_width(self, next_code: usize) -> u32 {
        let adjustment = match self {
            Self::Standard => 0,
            Self::Early => 1,
        };
        // 次の登録番号が 2^幅 - EarlyChange に達すると、次に読む符号の幅が増える。
        next_code
            .saturating_add(adjustment)
            .ilog2()
            .saturating_add(1)
            .min(12)
    }
}

pub(super) fn decode(
    input: &[u8],
    early_change: EarlyChange,
    limit: usize,
) -> Result<Vec<u8>, LzwError> {
    let mut reader = CodeReader::new(input);
    let mut decoder = Decoder::default();

    loop {
        let byte = reader.byte_position();
        let width = early_change.code_width(decoder.dictionary.next_code());
        match reader.read(width).ok_or(LzwError::MissingEod { byte })? {
            EOD => return Ok(decoder.output),
            CLEAR_TABLE => decoder.reset(),
            code => decoder.append(code, byte, limit)?,
        }
    }
}

/// 辞書と直前の符号は最後の ClearTable 以降の分だけ保持する。
#[derive(Default)]
struct Decoder {
    dictionary: Dictionary,
    previous: Option<u16>,
    reversed: Vec<u8>,
    output: Vec<u8>,
}

impl Decoder {
    fn reset(&mut self) {
        self.dictionary.clear();
        self.previous = None;
    }

    fn append(&mut self, code: u16, byte: usize, limit: usize) -> Result<(), LzwError> {
        let invalid = LzwError::InvalidCode { code, byte };
        let is_next_code = usize::from(code) == self.dictionary.next_code();
        let source = if is_next_code {
            self.previous.ok_or(invalid)?
        } else {
            code
        };

        self.reversed.clear();
        let first = self
            .dictionary
            .expand_reversed(source, &mut self.reversed)
            .ok_or(invalid)?;
        let added = self
            .reversed
            .len()
            .saturating_add(usize::from(is_next_code));
        if added > limit.saturating_sub(self.output.len()) {
            return Err(LzwError::OutputLimitExceeded { limit });
        }
        self.output.extend(self.reversed.iter().rev().copied());
        if is_next_code {
            // KwKwK: 未登録の次の符号は、直前の列にその先頭バイトを付けて復元する。
            self.output.push(first);
        }

        if let Some(previous) = self.previous {
            self.dictionary.insert(previous, first);
        }
        self.previous = Some(code);
        Ok(())
    }
}

#[cfg(test)]
mod tests;
