//! LZW 辞書の動的部分。単一バイトの符号は格納せず、値から直接復元する。

const FIRST_DYNAMIC_CODE: usize = 258;
const CAPACITY: usize = 4096 - FIRST_DYNAMIC_CODE;

struct Entry {
    prefix: u16,
    suffix: u8,
}

/// 各項目は自分より小さい登録済みの符号を接頭辞として指す。
#[derive(Default)]
pub(super) struct Dictionary(Vec<Entry>);

impl Dictionary {
    pub(super) fn next_code(&self) -> usize {
        FIRST_DYNAMIC_CODE + self.0.len()
    }

    pub(super) fn clear(&mut self) {
        self.0.clear();
    }

    pub(super) fn insert(&mut self, prefix: u16, suffix: u8) {
        // 満杯でも既存の符号は有効で、ClearTable まで上書きしない。
        if self.0.len() < CAPACITY {
            self.0.push(Entry { prefix, suffix });
        }
    }

    pub(super) fn expand_reversed(&self, mut code: u16, reversed: &mut Vec<u8>) -> Option<u8> {
        loop {
            if let Ok(byte) = u8::try_from(code) {
                reversed.push(byte);
                return Some(byte);
            }

            let index = usize::from(code).checked_sub(FIRST_DYNAMIC_CODE)?;
            let entry = self.0.get(index)?;
            reversed.push(entry.suffix);
            code = entry.prefix;
        }
    }
}
