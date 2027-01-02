import type { Brand } from "../../../utils/brand/index";
import { err, ok, type Result } from "../../../utils/result/index";
import type { ValueOf } from "../../../utils/types/utility-type";
import { Aes } from "../crypto/index";
import type { EncryptedPermissions } from "../permissions/index";
import type { AesKeyMaterial } from "../standard-algorithm/index";
import type { StandardSecurityHandler } from "../standard-security-handler/index";
import { PasswordHash } from "./password-hash/index";

const KEY_BYTES = 32;
const SALT_BYTES = 8;
const VALUE_BYTES = KEY_BYTES + 2 * SALT_BYTES;
const BLOCK_BYTES = 16;
const METADATA_OFFSET = 8;
const RESERVED = 0xffffffff;
const RESERVED_OFFSET = 4;

export const PasswordRoles = { User: "User", Owner: "Owner" } as const;
export type PasswordRole = ValueOf<typeof PasswordRoles>;

declare const Aes256FileKeyBrand: unique symbol;

/** R5・R6 でパスワードと /Perms の検証を通過した32バイトのファイル暗号鍵。 */
export type Aes256FileKey = Brand<Uint8Array, typeof Aes256FileKeyBrand>;

export type Aes256FileKeyError =
  | { readonly code: "UNSUPPORTED_REVISION" }
  | {
      readonly code: "INVALID_LENGTH";
      readonly key: "U" | "O" | "UE" | "OE" | "Perms";
      readonly actual: number;
    }
  | { readonly code: "INCORRECT_PASSWORD" }
  | { readonly code: "INVALID_HASH_INPUT" }
  | { readonly code: "INVALID_PERMISSIONS" };

type PasswordMaterial = {
  readonly expected: Uint8Array;
  readonly validationSalt: Uint8Array;
  readonly keySalt: Uint8Array;
  readonly userSuffix: Uint8Array;
  readonly encryptedKey: Uint8Array;
  readonly perms: EncryptedPermissions;
};

const PasswordMaterial = {
  /** 選択した役割が使う辞書項目だけを、パスワード照合に先立って検証する。 */
  create(
    handler: StandardSecurityHandler,
    keys: AesKeyMaterial,
    role: PasswordRole,
  ): Result<PasswordMaterial, Aes256FileKeyError> {
    const { userKey, ownerKey } = handler;

    if (userKey.length !== VALUE_BYTES) {
      return err({ code: "INVALID_LENGTH", key: "U", actual: userKey.length });
    }

    const owner = role === PasswordRoles.Owner;
    const invalidOwner = owner && ownerKey.length !== VALUE_BYTES;

    if (invalidOwner) {
      return err({ code: "INVALID_LENGTH", key: "O", actual: ownerKey.length });
    }

    const encryptedKey = owner ? keys.ownerEncryptedKey : keys.userEncryptedKey;

    if (encryptedKey.length !== KEY_BYTES) {
      return err({
        code: "INVALID_LENGTH",
        key: owner ? "OE" : "UE",
        actual: encryptedKey.length,
      });
    }

    const { perms } = keys;

    if (perms.length !== BLOCK_BYTES) {
      return err({
        code: "INVALID_LENGTH",
        key: "Perms",
        actual: perms.length,
      });
    }

    const value = owner ? ownerKey : userKey;

    return ok({
      expected: value.subarray(0, KEY_BYTES),
      validationSalt: value.subarray(KEY_BYTES, KEY_BYTES + SALT_BYTES),
      keySalt: value.subarray(KEY_BYTES + SALT_BYTES),
      userSuffix: owner ? userKey : new Uint8Array(),
      encryptedKey,
      perms,
    });
  },

  /** 検証値の全バイトを比較してから鍵用のハッシュを計算する。 */
  unlock(
    material: PasswordMaterial,
    input: PasswordHash,
  ): Result<Uint8Array, Aes256FileKeyError> {
    const validation = PasswordHash.digest(input, material.validationSalt);

    if (!validation.ok) {
      return validation;
    }

    let mismatch = 0;
    for (let index = 0; index < KEY_BYTES; index += 1) {
      mismatch |= validation.value[index] ^ material.expected[index];
    }

    if (mismatch !== 0) {
      return err({ code: "INCORRECT_PASSWORD" });
    }

    const wrappingKey = PasswordHash.digest(input, material.keySalt);

    if (!wrappingKey.ok) {
      return wrappingKey;
    }

    const cipher = Aes.create(wrappingKey.value);

    if (!cipher.ok) {
      return err({ code: "INVALID_HASH_INPUT" });
    }

    const candidate = Aes.decryptCbc(cipher.value, {
      iv: new Uint8Array(BLOCK_BYTES),
      ciphertext: material.encryptedKey,
    });

    if (!candidate.ok) {
      return err({ code: "INVALID_HASH_INPUT" });
    }

    return candidate;
  },
} as const;

function verifyPermissions(
  handler: StandardSecurityHandler,
  perms: EncryptedPermissions,
  candidate: Uint8Array,
): Result<Aes256FileKey, Aes256FileKeyError> {
  const cipher = Aes.create(candidate);

  if (!cipher.ok) {
    return err({ code: "INVALID_HASH_INPUT" });
  }

  const clear = Aes.decryptEcb(cipher.value, perms);

  if (!clear.ok) {
    return err({ code: "INVALID_PERMISSIONS" });
  }

  const bytes = clear.value;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const marker = handler.encryptMetadata ? "Tadb" : "Fadb";
  // 末尾4バイトは作成時の乱数なので照合対象に含めない。
  const valid =
    view.getInt32(0, true) === handler.permissions.bits &&
    view.getUint32(RESERVED_OFFSET, true) === RESERVED &&
    marker ===
      String.fromCharCode(
        ...bytes.subarray(METADATA_OFFSET, METADATA_OFFSET + marker.length),
      );

  if (!valid) {
    return err({ code: "INVALID_PERMISSIONS" });
  }

  return ok(candidate as Aes256FileKey);
}

export const Aes256FileKey = {
  /**
   * ISO 32000-2 §7.6.4.3 Algorithm 2.A で指定した役割だけを照合する。
   * @param handler 暗号化辞書から取得した標準セキュリティハンドラ。
   * @param role 利用者は /U・/UE、所有者は /O・/OE と /U を使う。
   * @param preparedPassword 呼び出し側で SASLprep 済みの文字列。UTF-8 の先頭127バイトを使う。
   * @returns 権限まで検証した鍵、または導出できなかった理由。
   */
  derive(
    handler: StandardSecurityHandler,
    role: PasswordRole,
    preparedPassword: string,
  ): Result<Aes256FileKey, Aes256FileKeyError> {
    const { algorithm } = handler;
    const supported = algorithm.kind === "V5R5" || algorithm.kind === "V5R6";

    if (!supported) {
      return err({ code: "UNSUPPORTED_REVISION" });
    }

    const material = PasswordMaterial.create(handler, algorithm.keys, role);

    if (!material.ok) {
      return material;
    }

    const input = PasswordHash.create({
      revision: algorithm.kind,
      preparedPassword,
      userSuffix: material.value.userSuffix,
    });
    const candidate = PasswordMaterial.unlock(material.value, input);

    if (!candidate.ok) {
      return candidate;
    }

    return verifyPermissions(handler, material.value.perms, candidate.value);
  },
} as const;
