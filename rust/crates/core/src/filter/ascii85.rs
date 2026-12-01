//! PDF `/ASCII85Decode` の展開（ISO 32000-1 §7.4.3）。

use crate::lexer::byte_kind::ByteKind;

const RADIX: u32 = 85;
const GROUP_DIGITS: usize = 5;

/// ASCII85 展開が失敗した理由。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ascii85Error {
    /// PDF の ASCII85 アルファベットにないバイト。
    InvalidByte(u8),
    /// グループの途中にゼロ短縮記号 `z` がある。
    MisplacedZeroGroup,
    /// 最終グループが 1 桁だけで、元のバイト数を確定できない。
    IncompleteGroup,
    /// 5 桁が 4 バイトで表せる数値を超えている。
    GroupOverflow,
    /// 終端の `~>` を読めなかった。
    MissingEndMarker,
    /// 展開後のバイト数が上限を超える。
    OutputLimitExceeded { limit: usize },
}

#[derive(Default)]
struct Group {
    value: u32,
    digits: usize,
}

impl Group {
    fn push(&mut self, digit: u32) -> Result<(), Ascii85Error> {
        self.value = self
            .value
            .checked_mul(RADIX)
            .and_then(|value| value.checked_add(digit))
            .ok_or(Ascii85Error::GroupOverflow)?;
        self.digits += 1;
        Ok(())
    }

    fn finish(mut self, output: &mut Output) -> Result<(), Ascii85Error> {
        if self.digits == 0 {
            return Ok(());
        }
        if self.digits == 1 {
            return Err(Ascii85Error::IncompleteGroup);
        }

        let output_len = self.digits - 1;
        while self.digits < GROUP_DIGITS {
            self.push(RADIX - 1)?;
        }
        let bytes = self.value.to_be_bytes();
        let prefix = bytes.get(..output_len).ok_or(Ascii85Error::GroupOverflow)?;
        output.append(prefix)
    }
}

struct Output {
    bytes: Vec<u8>,
    limit: usize,
}

impl Output {
    fn append(&mut self, bytes: &[u8]) -> Result<(), Ascii85Error> {
        if bytes.len() > self.limit.saturating_sub(self.bytes.len()) {
            return Err(Ascii85Error::OutputLimitExceeded { limit: self.limit });
        }
        self.bytes.extend_from_slice(bytes);
        Ok(())
    }
}

/// PDF の ASCII85 ストリームを `limit` バイトまで展開する。
pub(super) fn decode(input: &[u8], limit: usize) -> Result<Vec<u8>, Ascii85Error> {
    let mut output = Output {
        bytes: Vec::new(),
        limit,
    };
    let mut group = Group::default();
    let mut bytes = input.iter().copied();

    while let Some(byte) = bytes.next() {
        match byte {
            b'~' if bytes.next() == Some(b'>') => {
                group.finish(&mut output)?;
                return Ok(output.bytes);
            }
            b'~' => return Err(Ascii85Error::MissingEndMarker),
            b'z' if group.digits == 0 => output.append(&0_u32.to_be_bytes())?,
            b'z' => return Err(Ascii85Error::MisplacedZeroGroup),
            b'!'..=b'u' => {
                group.push(u32::from(byte - b'!'))?;
                if group.digits == GROUP_DIGITS {
                    output.append(&group.value.to_be_bytes())?;
                    group = Group::default();
                }
            }
            other if ByteKind::is_whitespace(other) => {}
            other => return Err(Ascii85Error::InvalidByte(other)),
        }
    }

    Err(Ascii85Error::MissingEndMarker)
}

#[cfg(test)]
mod tests;
