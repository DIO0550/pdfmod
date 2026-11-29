import { none, type Option, some } from "../../../../utils/option/index";
import { err, ok, type Result } from "../../../../utils/result/index";
import type { ValueOf } from "../../../../utils/types/utility-type";
import { AesBlock } from "./block/index";
import { AES_BLOCK_BYTES, AesKeySchedule } from "./key-schedule/index";

const SIGN_SHIFT = 31;
const createBlockCipher = Symbol("AES のブロック処理");

/** 鍵長の検証とラウンド鍵の展開を終えた AES-128 または AES-256。 */
export type Aes = {
  readonly [createBlockCipher]: () => AesBlock;
};

export const AesErrors = {
  KeyLength: "INVALID_AES_KEY_LENGTH",
  IvLength: "INVALID_AES_IV_LENGTH",
  BlockLength: "INVALID_AES_BLOCK_LENGTH",
  Padding: "INVALID_AES_PADDING",
} as const;

export type AesError = ValueOf<typeof AesErrors>;
type CbcError = typeof AesErrors.IvLength | typeof AesErrors.BlockLength;
type PdfCbcError = typeof AesErrors.BlockLength | typeof AesErrors.Padding;

function hasCompleteBlocks(bytes: Uint8Array): boolean {
  return bytes.length > 0 && bytes.length % AES_BLOCK_BYTES === 0;
}

function cbcLengthError(iv: Uint8Array, bytes: Uint8Array): Option<CbcError> {
  if (iv.length !== AES_BLOCK_BYTES) {
    return some(AesErrors.IvLength);
  }

  if (!hasCompleteBlocks(bytes)) {
    return some(AesErrors.BlockLength);
  }

  return none;
}

function decryptCbcBlocks(
  aes: Aes,
  input: { readonly iv: Uint8Array; readonly ciphertext: Uint8Array },
): Uint8Array {
  const { iv, ciphertext } = input;
  const block = aes[createBlockCipher]();
  const output = new Uint8Array(ciphertext.length);
  for (let offset = 0; offset < ciphertext.length; offset += AES_BLOCK_BYTES) {
    const decrypted = block.decrypt(ciphertext, offset);
    const previous = offset === 0 ? iv : ciphertext;
    const previousOffset = offset === 0 ? 0 : offset - AES_BLOCK_BYTES;

    for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
      output[offset + index] =
        decrypted[index] ^ previous[previousOffset + index];
    }
  }

  return output;
}

function removePdfPadding(
  plaintext: Uint8Array,
): Result<Uint8Array, typeof AesErrors.Padding> {
  const size = plaintext[plaintext.length - 1];
  let mismatch = 0;

  // 全末尾ブロックを読み、最初に不一致を見つけた位置では終了しない。
  for (let index = 1; index <= AES_BLOCK_BYTES; index += 1) {
    const mask = (index - size - 1) >> SIGN_SHIFT;
    mismatch |= (plaintext[plaintext.length - index] ^ size) & mask;
  }

  const invalid = size === 0 || size > AES_BLOCK_BYTES || mismatch !== 0;

  if (invalid) {
    return err(AesErrors.Padding);
  }

  return ok(plaintext.subarray(0, plaintext.length - size));
}

export const Aes = {
  /** 16または32バイトの鍵を受け取り、鍵をコピーしてラウンド鍵を展開する。 */
  create(secret: Uint8Array): Result<Aes, typeof AesErrors.KeyLength> {
    const schedule = AesKeySchedule.create(secret);

    if (!schedule.some) {
      return err(AesErrors.KeyLength);
    }

    // 鍵はクロージャーに保持し、返す値をログに出しても展開済みの鍵は列挙されない。
    return ok({
      [createBlockCipher]: () => new AesBlock(schedule.value),
    });
  },

  /** /Perms などのため、独立した1ブロックをパディングなしで復号する。 */
  decryptEcb(
    aes: Aes,
    ciphertext: Uint8Array,
  ): Result<Uint8Array, typeof AesErrors.BlockLength> {
    if (ciphertext.length !== AES_BLOCK_BYTES) {
      return err(AesErrors.BlockLength);
    }

    return ok(aes[createBlockCipher]().decrypt(ciphertext));
  },

  /** IV が別にある CBC。1ブロック以上を復号し、末尾バイトを除去しない。 */
  decryptCbc(
    aes: Aes,
    input: { readonly iv: Uint8Array; readonly ciphertext: Uint8Array },
  ): Result<Uint8Array, CbcError> {
    const invalid = cbcLengthError(input.iv, input.ciphertext);

    if (invalid.some) {
      return err(invalid.value);
    }

    return ok(decryptCbcBlocks(aes, input));
  },

  /** R6 の反復ハッシュで使う CBC。1ブロック以上を暗号化し、パディングを追加しない。 */
  encryptCbc(
    aes: Aes,
    input: { readonly iv: Uint8Array; readonly plaintext: Uint8Array },
  ): Result<Uint8Array, CbcError> {
    const { iv, plaintext } = input;

    const invalid = cbcLengthError(iv, plaintext);

    if (invalid.some) {
      return err(invalid.value);
    }

    const block = aes[createBlockCipher]();
    const output = new Uint8Array(plaintext.length);
    const mixed = new Uint8Array(AES_BLOCK_BYTES);
    let previous = iv;

    for (let offset = 0; offset < plaintext.length; offset += AES_BLOCK_BYTES) {
      for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
        mixed[index] = plaintext[offset + index] ^ previous[index];
      }

      previous = block.encrypt(mixed);
      output.set(previous, offset);
    }

    return ok(output);
  },

  /** PDF の本文用。先頭16バイトを IV として読み、復号後に PKCS#7 を検証・除去する。 */
  decryptPdfCbc(aes: Aes, bytes: Uint8Array): Result<Uint8Array, PdfCbcError> {
    const iv = bytes.subarray(0, AES_BLOCK_BYTES);
    const ciphertext = bytes.subarray(AES_BLOCK_BYTES);

    if (!hasCompleteBlocks(ciphertext)) {
      return err(AesErrors.BlockLength);
    }

    return removePdfPadding(decryptCbcBlocks(aes, { iv, ciphertext }));
  },
} as const;
