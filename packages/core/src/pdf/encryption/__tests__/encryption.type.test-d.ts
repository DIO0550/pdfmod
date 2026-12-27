import { expectTypeOf, test } from "vitest";
import type {
  AesKeyMaterial,
  CryptFilter,
  CryptFilterMethod,
  EncryptDictionary,
  KeyLength,
  StandardAlgorithm,
  StandardSecurityHandler,
} from "../../../index";
import {
  EncryptedPermissions,
  OwnerEncryptedKey,
  OwnerKey,
  UserEncryptedKey,
  UserKey,
} from "../../../index";

const revisionSix = 6;
const legacyKeyBits = 40;
const unalignedKeyBits = 44;
const aes256Bits = 256;
const aes128Bits = 128;

test("所有者用 /O と利用者用 /U は相互に代入できない", () => {
  expectTypeOf<StandardSecurityHandler["ownerKey"]>().toEqualTypeOf<OwnerKey>();
  expectTypeOf<StandardSecurityHandler["userKey"]>().toEqualTypeOf<UserKey>();
  expectTypeOf<OwnerKey>().not.toExtend<UserKey>();
  expectTypeOf<UserKey>().not.toExtend<OwnerKey>();
  expectTypeOf<OwnerKey>().toExtend<Uint8Array>();
  expectTypeOf<UserKey>().toExtend<Uint8Array>();
});

test("鍵の生成は生のバイト列と同じ役割の鍵を受け付ける", () => {
  const bytes = new Uint8Array();
  const owner = OwnerKey.fromBytes(bytes);
  const user = UserKey.fromBytes(bytes);

  expectTypeOf(OwnerKey.fromBytes(owner)).toEqualTypeOf<OwnerKey>();
  expectTypeOf(UserKey.fromBytes(user)).toEqualTypeOf<UserKey>();

  // @ts-expect-error /U を /O として扱うことはできない。
  OwnerKey.fromBytes(user);
  // @ts-expect-error /O を /U として扱うことはできない。
  UserKey.fromBytes(owner);
});

test("暗号化ファイル鍵は役割と認証用の値を取り違えられない", () => {
  const bytes = new Uint8Array();
  const owner = OwnerEncryptedKey.fromBytes(bytes);
  const user = UserEncryptedKey.fromBytes(bytes);

  expectTypeOf(owner).toEqualTypeOf<AesKeyMaterial["ownerEncryptedKey"]>();
  expectTypeOf(user).toEqualTypeOf<AesKeyMaterial["userEncryptedKey"]>();
  expectTypeOf(owner).not.toExtend<typeof user>();
  expectTypeOf(user).not.toExtend<typeof owner>();
  expectTypeOf(OwnerEncryptedKey.fromBytes(owner)).toEqualTypeOf<
    typeof owner
  >();
  expectTypeOf(UserEncryptedKey.fromBytes(user)).toEqualTypeOf<typeof user>();

  // @ts-expect-error /UE は /OE に使えない。
  OwnerEncryptedKey.fromBytes(user);
  // @ts-expect-error /OE は /UE に使えない。
  UserEncryptedKey.fromBytes(owner);
  // @ts-expect-error 所有者の認証値 /O は暗号化ファイル鍵 /OE に使えない。
  OwnerEncryptedKey.fromBytes(OwnerKey.fromBytes(bytes));
  // @ts-expect-error 利用者の暗号化ファイル鍵 /UE は認証値 /U に使えない。
  UserKey.fromBytes(user);
});

test("/Perms は暗号化ファイル鍵と区別される", () => {
  const bytes = new Uint8Array();
  const perms = EncryptedPermissions.fromBytes(bytes);
  expectTypeOf(perms).toEqualTypeOf<AesKeyMaterial["perms"]>();
  expectTypeOf(EncryptedPermissions.fromBytes(perms)).toEqualTypeOf<
    typeof perms
  >();
  expectTypeOf(perms).toExtend<Uint8Array>();

  // @ts-expect-error /OE を /Perms として使えない。
  EncryptedPermissions.fromBytes(OwnerEncryptedKey.fromBytes(bytes));
  // @ts-expect-error /Perms を /UE として使えない。
  UserEncryptedKey.fromBytes(perms);
});

test("/V と /R の有効な6組だけを型として表現できる", () => {
  expectTypeOf<StandardAlgorithm["kind"]>().toEqualTypeOf<
    "V1R2" | "V1R3" | "V2R3" | "V4R4" | "V5R5" | "V5R6"
  >();

  expectTypeOf<{ kind: "V1R6" }>().not.toExtend<StandardAlgorithm>();

  expectTypeOf<{
    version: 1;
    revision: typeof revisionSix;
  }>().not.toExtend<StandardAlgorithm>();

  // 不正な組を型として構築できないことをコンパイラでも確認する。
  // @ts-expect-error V1R6 は仕様上の組み合わせではない。
  const invalid: StandardAlgorithm = { kind: "V1R6" };

  expectTypeOf(invalid).toEqualTypeOf<StandardAlgorithm>();
});

test("V4R4 には crypt filter が必須で V5R6 には追加鍵が必須", () => {
  expectTypeOf<{
    kind: "V4R4";
    keyLength: typeof legacyKeyBits;
  }>().not.toExtend<StandardAlgorithm>();

  expectTypeOf<{ kind: "V5R6" }>().not.toExtend<StandardAlgorithm>();

  expectTypeOf<
    Extract<StandardAlgorithm, { kind: "V1R2" }>
  >().not.toHaveProperty("keys");
});

test("鍵長と暗号方式には任意の数値や文字列を渡せない", () => {
  expectTypeOf<number>().not.toExtend<KeyLength>();

  expectTypeOf<typeof unalignedKeyBits>().not.toExtend<KeyLength>();

  expectTypeOf<string>().not.toExtend<CryptFilterMethod>();
});

test("未対応辞書は生辞書を保持して標準ハンドラとは区別される", () => {
  expectTypeOf<
    Extract<EncryptDictionary, { type: "Unsupported" }>
  >().toHaveProperty("raw");

  expectTypeOf<
    Extract<EncryptDictionary, { type: "Standard" }>
  >().not.toHaveProperty("raw");
});

test("アルゴリズムの種類から固定鍵長が決まり別の長さは代入できない", () => {
  expectTypeOf<
    Extract<StandardAlgorithm, { kind: "V1R2" | "V1R3" }>["keyLength"]
  >().toEqualTypeOf<typeof legacyKeyBits>();

  expectTypeOf<
    Extract<StandardAlgorithm, { kind: "V5R5" | "V5R6" }>["keyLength"]
  >().toEqualTypeOf<typeof aes256Bits>();

  expectTypeOf<
    Extract<StandardAlgorithm, { kind: "V2R3" | "V4R4" }>["keyLength"]
  >().toEqualTypeOf<KeyLength>();

  expectTypeOf<{
    kind: "V1R2";
    keyLength: typeof aes128Bits;
  }>().not.toExtend<StandardAlgorithm>();

  type Aes256 = Extract<StandardAlgorithm, { kind: "V5R6" }>;
  expectTypeOf<
    Omit<Aes256, "keyLength"> & { keyLength: typeof aes128Bits }
  >().not.toExtend<StandardAlgorithm>();
});

test("AES方式の鍵長は128または256の固定値で結び付く", () => {
  expectTypeOf<
    Extract<CryptFilter, { method: "AESV2" }>["keyLength"]
  >().toEqualTypeOf<typeof aes128Bits>();

  expectTypeOf<
    Extract<CryptFilter, { method: "AESV3" }>["keyLength"]
  >().toEqualTypeOf<typeof aes256Bits>();

  type Aes128 = Extract<CryptFilter, { method: "AESV2" }>;
  expectTypeOf<
    Omit<Aes128, "keyLength"> & { keyLength: typeof aes256Bits }
  >().not.toExtend<CryptFilter>();

  type Aes256 = Extract<CryptFilter, { method: "AESV3" }>;
  expectTypeOf<
    Omit<Aes256, "keyLength"> & { keyLength: typeof aes128Bits }
  >().not.toExtend<CryptFilter>();
});
