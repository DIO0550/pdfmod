import type { Brand, Unbranded } from "../../../../utils/brand/index";
import { ok, type Result } from "../../../../utils/result/index";
import type { PdfDictionaryReader } from "../../../dictionary-reader/index";
import { EncryptDictReader } from "../../dict-reader/index";
import type { EncryptError } from "../../error/index";
import { EncryptedPermissions } from "../../permissions/index";

type UnbrandedBytes = Unbranded<Uint8Array>;

declare const OwnerEncryptedKeyBrand: unique symbol;

/** /OE。所有者パスワードから導出した鍵で暗号化されたファイル鍵。 */
export type OwnerEncryptedKey = Brand<
  Uint8Array,
  typeof OwnerEncryptedKeyBrand
>;

export const OwnerEncryptedKey = {
  /**
   * @param bytes 暗号化辞書の /OE から読んだバイト列。
   * @returns 元のバイト列を所有者用の暗号化ファイル鍵として扱う値。
   */
  fromBytes(bytes: UnbrandedBytes | OwnerEncryptedKey): OwnerEncryptedKey {
    return bytes as OwnerEncryptedKey;
  },
} as const;

declare const UserEncryptedKeyBrand: unique symbol;

/** /UE。利用者パスワードから導出した鍵で暗号化されたファイル鍵。 */
export type UserEncryptedKey = Brand<Uint8Array, typeof UserEncryptedKeyBrand>;

export const UserEncryptedKey = {
  /**
   * @param bytes 暗号化辞書の /UE から読んだバイト列。
   * @returns 元のバイト列を利用者用の暗号化ファイル鍵として扱う値。
   */
  fromBytes(bytes: UnbrandedBytes | UserEncryptedKey): UserEncryptedKey {
    return bytes as UserEncryptedKey;
  },
} as const;

/** /R 5・6 でのみ必要となる暗号化ファイル鍵と権限のバイト列。 */
export type AesKeyMaterial = {
  readonly ownerEncryptedKey: OwnerEncryptedKey;
  readonly userEncryptedKey: UserEncryptedKey;
  /**
   * /Perms の暗号文。旧 Uint8Array フィールドからの破壊的変更。
   * 手動構築では `perms: EncryptedPermissions.fromBytes(bytes)` とする。
   * 辞書解析は任意長を保持する。AES-256 鍵導出に使う側が16バイトであることを確認する。
   */
  readonly perms: EncryptedPermissions;
};

export const AesKeyMaterial = {
  /**
   * AESの追加鍵を読む。バイト列の長さの検証は鍵導出の責務。
   * @param reader 暗号化辞書とエラー位置。
   * @returns 鍵材料。必須キーの欠落・型不一致ならエラー。
   */
  fromDictionary(
    reader: PdfDictionaryReader,
  ): Result<AesKeyMaterial, EncryptError> {
    const owner = EncryptDictReader.required(reader, {
      key: "OE",
      type: "string",
    });

    if (!owner.ok) {
      return owner;
    }

    const user = EncryptDictReader.required(reader, {
      key: "UE",
      type: "string",
    });

    if (!user.ok) {
      return user;
    }

    const perms = EncryptDictReader.required(reader, {
      key: "Perms",
      type: "string",
    });

    if (!perms.ok) {
      return perms;
    }

    return ok({
      ownerEncryptedKey: OwnerEncryptedKey.fromBytes(owner.value.value),
      userEncryptedKey: UserEncryptedKey.fromBytes(user.value.value),
      perms: EncryptedPermissions.fromBytes(perms.value.value),
    });
  },
} as const;
