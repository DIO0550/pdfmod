//! PDF のランレングス圧縮を展開する（ISO 32000-1 §7.4.5）。

const END_OF_DATA: u8 = 128;

/// RunLength ストリームを展開できなかった理由。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RunLengthError {
    /// リテラルの長さバイトが指定した個数に入力が足りない。
    TruncatedLiteral { expected: usize, available: usize },
    /// 繰り返す値が長さバイトの後にない。
    MissingRepeatByte,
    /// 次の長さバイトを読む位置で、終端マーカーに達する前に入力が尽きた。
    MissingEndMarker,
    /// 次の run を追加すると累計出力が上限を超える。
    OutputLimitExceeded { limit: usize },
    /// 上限内で要求した出力バッファを確保できなかった。
    OutputAllocationFailed { requested_capacity: usize },
}

/// 出力の長さと、バッファに要求する容量を段の上限内に保つ。
struct Output {
    bytes: Vec<u8>,
    limit: usize,
}

impl Output {
    /// run 全体を追加できることを確認し、追加後の長さを返す。
    fn reserve_run(&mut self, count: usize) -> Result<usize, RunLengthError> {
        let len = self.bytes.len();
        let end = len
            .checked_add(count)
            .filter(|&end| end <= self.limit)
            .ok_or(RunLengthError::OutputLimitExceeded { limit: self.limit })?;
        let capacity = self.bytes.capacity();
        if end > capacity {
            // 短い run が連続しても再確保は倍増時だけにし、上限で増加を止める。
            let requested_capacity = capacity.saturating_mul(2).max(end).min(self.limit);
            self.bytes
                .try_reserve_exact(requested_capacity - len)
                .map_err(|_| RunLengthError::OutputAllocationFailed { requested_capacity })?;
        }
        Ok(end)
    }
}

/// 各 run の先頭にある長さバイトを読み、終端までを展開する。
/// run の途中や終端前の EOF、出力上限超過、確保失敗はエラーを返す。
pub(super) fn decode(mut input: &[u8], limit: usize) -> Result<Vec<u8>, RunLengthError> {
    let mut output = Output {
        bytes: Vec::new(),
        limit,
    };

    while let Some((&length, rest)) = input.split_first() {
        match length {
            END_OF_DATA => return Ok(output.bytes),
            0..=127 => {
                let count = usize::from(length) + 1;
                let (literal, next) =
                    rest.split_at_checked(count)
                        .ok_or(RunLengthError::TruncatedLiteral {
                            expected: count,
                            available: rest.len(),
                        })?;
                output.reserve_run(count)?;
                output.bytes.extend_from_slice(literal);
                input = next;
            }
            129..=255 => {
                let (&value, next) = rest
                    .split_first()
                    .ok_or(RunLengthError::MissingRepeatByte)?;
                let count = 257 - usize::from(length);
                let end = output.reserve_run(count)?;
                output.bytes.resize(end, value);
                input = next;
            }
        }
    }
    Err(RunLengthError::MissingEndMarker)
}

#[cfg(test)]
mod tests;
