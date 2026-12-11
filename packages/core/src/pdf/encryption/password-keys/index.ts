import type { Brand } from "../../../utils/brand/index";

declare const OwnerKeyBrand: unique symbol;
declare const UserKeyBrand: unique symbol;

type UnbrandedBytes = Uint8Array & { readonly __brand?: never };

/** 暗号化辞書の /O。長さは所有者用の値を使う認証・鍵導出時に検証する。 */
export type OwnerKey = Brand<Uint8Array, typeof OwnerKeyBrand>;

export const OwnerKey = {
  /**
   * @param bytes 暗号化辞書の /O から読み取ったバイト列。
   * @returns 元のバイト列を所有者用として扱う値。
   */
  fromBytes(bytes: UnbrandedBytes | OwnerKey): OwnerKey {
    return bytes as OwnerKey;
  },
} as const;

/** 暗号化辞書の /U。長さは利用者用の値を使う認証時に検証する。 */
export type UserKey = Brand<Uint8Array, typeof UserKeyBrand>;

export const UserKey = {
  /**
   * @param bytes 暗号化辞書の /U から読み取ったバイト列。
   * @returns 元のバイト列を利用者用として扱う値。
   */
  fromBytes(bytes: UnbrandedBytes | UserKey): UserKey {
    return bytes as UserKey;
  },
} as const;
