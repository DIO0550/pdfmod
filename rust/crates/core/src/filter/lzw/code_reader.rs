//! バイトをまたぐ PDF LZW の符号を MSB から読む。

/// 読み取り境界では `pending` に次の符号の先頭 0〜7 ビットを保持する。
pub(super) struct CodeReader<'a> {
    input: &'a [u8],
    next_byte: usize,
    pending: u32,
    available: u32,
}

impl<'a> CodeReader<'a> {
    pub(super) fn new(input: &'a [u8]) -> Self {
        Self {
            input,
            next_byte: 0,
            pending: 0,
            available: 0,
        }
    }

    pub(super) fn byte_position(&self) -> usize {
        self.next_byte
            .saturating_sub(usize::from(self.available != 0))
    }

    /// 幅は LZW の 9〜12 ビット。入力が尽きた場合は `None`。
    pub(super) fn read(&mut self, width: u32) -> Option<u16> {
        while self.available < width {
            let byte = self.input.get(self.next_byte)?;
            self.pending = (self.pending << u8::BITS) | u32::from(*byte);
            self.available += u8::BITS;
            self.next_byte += 1;
        }

        self.available -= width;
        let code = self.pending >> self.available;
        self.pending &= (1 << self.available) - 1;
        u16::try_from(code).ok()
    }
}
