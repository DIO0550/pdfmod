//! R5・R6 のファイル暗号鍵導出（ISO 32000-2:2020 §7.6.4.3 Algorithm 2.A）。

mod hash;

use std::fmt;

use self::hash::Revision;
use super::aes::Aes;
use super::algorithm::{AesKeyMaterial, OwnerEncryptedKey, StandardAlgorithm, UserEncryptedKey};
use super::key::EncryptKey;
use super::permissions::{EncryptedPermissions, Permissions};
use super::standard::{OwnerKey, StandardSecurityHandler, UserKey};

const ENTRY_LEN: usize = 48;
const KEY_LEN: usize = 32;
const PERMS_LEN: usize = 16;
const SALT_LEN: usize = 8;
const MAX_PASSWORD_BYTES: usize = 127;

/// 指定したパスワードに対応する辞書項目を選ぶ。
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PasswordRole {
    /// 利用者。検証には `/U`、鍵の取り出しには `/UE` を使う。
    User,
    /// 所有者。`/O` と `/OE` を使い、ハッシュには `/U` も加える。
    Owner,
}

/// R5・R6 の鍵導出に使う、UTF-8 入力の先頭から最大 127 バイト。
/// 末尾が文字の途中になることがあるため、バイト列として借用する。
#[derive(Clone, Copy)]
pub(super) struct Aes256Password<'a>(&'a [u8]);

impl<'a> Aes256Password<'a> {
    /// 先頭 127 バイトを覆う文字までに不正な UTF-8 があれば `None` を返す。
    pub(super) fn from_bytes(bytes: &'a [u8]) -> Option<Self> {
        // 127 バイト目から始まる 4 バイト文字の末尾まで確認できれば十分。
        const UTF8_WINDOW_LEN: usize = MAX_PASSWORD_BYTES + 3;
        let window = bytes.get(..UTF8_WINDOW_LEN).unwrap_or(bytes);
        let utf8 = std::str::from_utf8(window);

        // 先頭 127 バイトを覆う文字が有効なら、その後の不正や文字の途切れは無視する。
        if utf8.is_err_and(|error| error.valid_up_to() < MAX_PASSWORD_BYTES) {
            return None;
        }

        Some(Self::truncate(window))
    }

    fn truncate(bytes: &'a [u8]) -> Self {
        Self(bytes.get(..MAX_PASSWORD_BYTES).unwrap_or(bytes))
    }

    fn as_bytes(&self) -> &[u8] {
        self.0
    }
}

impl<'a> From<&'a str> for Aes256Password<'a> {
    fn from(prepared: &'a str) -> Self {
        Self::truncate(prepared.as_bytes())
    }
}

/// パスワードと `/Perms` の検証を通過した 32 バイトのファイル暗号鍵。
#[must_use]
pub struct Aes256FileKey([u8; KEY_LEN]);

impl Aes256FileKey {
    /// ファイル暗号鍵の 32 バイトを借用する。
    #[must_use]
    pub fn as_bytes(&self) -> &[u8; KEY_LEN] {
        &self.0
    }

    /// 検証済みの鍵を、復号結果で所有できるように複製する。
    pub(super) fn copy_for_object_decryption(&self) -> Self {
        Self(self.0)
    }
}

impl fmt::Debug for Aes256FileKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Aes256FileKey")
            .finish_non_exhaustive()
    }
}

/// AES-256 のファイル暗号鍵を返せない理由。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Aes256FileKeyError {
    /// R2〜R4 は Algorithm 2 を使う。
    UnsupportedRevision,
    /// 鍵導出に使う辞書項目の長さが不正。
    InvalidEntryLength {
        /// 長さが不正な辞書キー。
        key: EncryptKey,
        /// 実際のバイト数。
        actual: usize,
    },
    /// 指定した役割の検証ハッシュと一致しない。
    IncorrectPassword,
    /// 復号した `/Perms` の固定値・権限・メタデータフラグが辞書と一致しない。
    InvalidPermissions,
    /// SHA-2 の入力長または反復中のブロック長を扱えない。
    InvalidHashInput,
}

/// 長さの検証を終えた /Perms。内容は候補のファイル鍵を使って照合する。
struct EncryptedPermissionsBlock<'a>(&'a [u8; PERMS_LEN]);

impl EncryptedPermissions {
    fn aes256_block(&self) -> Result<EncryptedPermissionsBlock<'_>, Aes256FileKeyError> {
        fixed_entry(EncryptKey::Perms, self.as_bytes()).map(EncryptedPermissionsBlock)
    }
}

impl EncryptedPermissionsBlock<'_> {
    fn verify_file_key(
        self,
        candidate: [u8; KEY_LEN],
        permissions: Permissions,
        encrypt_metadata: bool,
    ) -> Result<Aes256FileKey, Aes256FileKeyError> {
        let clear = Aes::new_256(&candidate).decrypt_ecb_block(self.0);
        let [a, b, c, d] = permissions.bits().to_le_bytes();
        let flag = if encrypt_metadata { b'T' } else { b'F' };
        let expected = [a, b, c, d, 0xff, 0xff, 0xff, 0xff, flag, b'a', b'd', b'b'];
        // 末尾 4 バイトは PDF 作成時の乱数なので比較しない。
        if !clear.starts_with(&expected) {
            return Err(Aes256FileKeyError::InvalidPermissions);
        }
        Ok(Aes256FileKey(candidate))
    }
}

impl StandardSecurityHandler {
    /// 指定した役割でパスワードと権限を検証し、R5・R6 のファイル暗号鍵を返す。
    /// SASLprep は呼び出し側で行う。準備済み文字列の UTF-8 の先頭 127 バイトを使用する。
    ///
    /// # Errors
    ///
    /// 対象外の版、必要な項目の長さ不正、ハッシュ計算の失敗、パスワード・権限の不一致。
    pub fn derive_aes256_file_key(
        &self,
        role: PasswordRole,
        prepared_password: &str,
    ) -> Result<Aes256FileKey, Aes256FileKeyError> {
        self.derive_aes256_file_key_prepared(role, Some(prepared_password.into()))
    }

    /// 不正な UTF-8 のみ `None` となり、空のパスワードは 0 バイトの値を持つ。
    pub(super) fn derive_aes256_file_key_prepared(
        &self,
        role: PasswordRole,
        password: Option<Aes256Password<'_>>,
    ) -> Result<Aes256FileKey, Aes256FileKeyError> {
        let (revision, keys) = match self.algorithm() {
            StandardAlgorithm::V5R5 { keys, .. } => (Revision::R5, keys),
            StandardAlgorithm::V5R6 { keys, .. } => (Revision::R6, keys),
            StandardAlgorithm::V1R2
            | StandardAlgorithm::V1R3
            | StandardAlgorithm::V2R3 { .. }
            | StandardAlgorithm::V4R4 { .. } => {
                return Err(Aes256FileKeyError::UnsupportedRevision);
            }
        };

        let material = Aes256PasswordMaterial::from_handler(self, keys, role)?;
        let perms = keys.perms.aes256_block()?;

        // パスワードの UTF-8 が不正でも、この役割で使う辞書項目の破損を先に報告する。
        let password = password.ok_or(Aes256FileKeyError::IncorrectPassword)?;
        let key = material.unlock(revision, password)?;
        perms.verify_file_key(key, self.permissions(), self.encrypt_metadata())
    }
}

/// 一方の役割の検証値・暗号化ファイル鍵と、ハッシュに加える利用者情報をまとめて借りる。
struct Aes256PasswordMaterial<'a> {
    value: &'a [u8; ENTRY_LEN],
    encrypted_key: &'a [u8; KEY_LEN],
    user_data: &'a [u8],
}

impl OwnerKey {
    fn aes256_bytes(&self) -> Result<&[u8; ENTRY_LEN], Aes256FileKeyError> {
        fixed_entry(EncryptKey::O, self.as_bytes())
    }
}

impl UserKey {
    fn aes256_bytes(&self) -> Result<&[u8; ENTRY_LEN], Aes256FileKeyError> {
        fixed_entry(EncryptKey::U, self.as_bytes())
    }
}

impl<'a> Aes256PasswordMaterial<'a> {
    fn from_handler(
        handler: &'a StandardSecurityHandler,
        keys: &'a AesKeyMaterial,
        role: PasswordRole,
    ) -> Result<Self, Aes256FileKeyError> {
        match role {
            PasswordRole::User => Self::for_user(handler.user_key(), &keys.user_encrypted_key),
            PasswordRole::Owner => Self::for_owner(
                handler.user_key(),
                handler.owner_key(),
                &keys.owner_encrypted_key,
            ),
        }
    }

    fn for_user(
        user: &'a UserKey,
        encrypted_key: &'a UserEncryptedKey,
    ) -> Result<Self, Aes256FileKeyError> {
        Ok(Self {
            value: user.aes256_bytes()?,
            encrypted_key: fixed_entry(EncryptKey::UE, encrypted_key.as_bytes())?,
            user_data: &[],
        })
    }

    fn for_owner(
        user: &'a UserKey,
        owner: &'a OwnerKey,
        encrypted_key: &'a OwnerEncryptedKey,
    ) -> Result<Self, Aes256FileKeyError> {
        let user_data = user.aes256_bytes()?;
        Ok(Self {
            value: owner.aes256_bytes()?,
            encrypted_key: fixed_entry(EncryptKey::OE, encrypted_key.as_bytes())?,
            user_data,
        })
    }

    fn unlock(
        &self,
        revision: Revision,
        password: Aes256Password<'_>,
    ) -> Result<[u8; KEY_LEN], Aes256FileKeyError> {
        let (expected, salts) = self.value.split_at(KEY_LEN);
        let (validation_salt, key_salt) = salts.split_at(SALT_LEN);
        let validation = revision.hash(password, validation_salt, self.user_data)?;
        let mismatch = validation
            .iter()
            .zip(expected)
            .fold(0, |diff, (a, b)| diff | (a ^ b));
        if mismatch != 0 {
            return Err(Aes256FileKeyError::IncorrectPassword);
        }

        let wrapping_key = revision.hash(password, key_salt, self.user_data)?;
        let mut key = *self.encrypted_key;
        let (blocks, _) = key.as_chunks_mut::<16>();
        Aes::new_256(&wrapping_key).decrypt_cbc_blocks(&[0; 16], blocks);
        Ok(key)
    }
}

fn fixed_entry<const N: usize>(
    key: EncryptKey,
    bytes: &[u8],
) -> Result<&[u8; N], Aes256FileKeyError> {
    bytes
        .try_into()
        .map_err(|_| Aes256FileKeyError::InvalidEntryLength {
            key,
            actual: bytes.len(),
        })
}

#[cfg(test)]
mod tests;
