import { none, type Option, some } from "../../../../../utils/option/index";
import { AesByte } from "../byte/index";

export const AES_BLOCK_BYTES = 16;
const AES128_KEY_BYTES = 16;
const AES256_KEY_BYTES = 32;
const AES128_ROUNDS = 10;
const AES256_ROUNDS = 14;
const WORD_BYTES = 4;
const HALF_AES256_KEY_BYTES = AES256_KEY_BYTES / 2;
const expanded = Symbol("AES のラウンド鍵");

/** FIPS 197 §5.2 の鍵展開済みデータ。ラウンド数と展開後のバイト数が対応する。 */
export type AesKeySchedule = {
  readonly [expanded]: Uint8Array;
  readonly rounds: typeof AES128_ROUNDS | typeof AES256_ROUNDS;
};

export const AesKeySchedule = {
  create(key: Uint8Array): Option<AesKeySchedule> {
    const keyBytes = key.length;
    const supported =
      keyBytes === AES128_KEY_BYTES || keyBytes === AES256_KEY_BYTES;

    if (!supported) {
      return none;
    }

    const rounds =
      keyBytes === AES128_KEY_BYTES ? AES128_ROUNDS : AES256_ROUNDS;
    const bytes = new Uint8Array((rounds + 1) * AES_BLOCK_BYTES);
    const word = new Uint8Array(WORD_BYTES);
    let roundConstant = 1;
    bytes.set(key);

    for (let offset = keyBytes; offset < bytes.length; offset += WORD_BYTES) {
      word.set(bytes.subarray(offset - WORD_BYTES, offset));
      const relativeOffset = offset % keyBytes;
      const substituteOnly =
        keyBytes === AES256_KEY_BYTES &&
        relativeOffset === HALF_AES256_KEY_BYTES;

      if (relativeOffset === 0) {
        const first = word[0];
        word.copyWithin(0, 1);
        word[WORD_BYTES - 1] = first;
        word.set(word.map(AesByte.substitute));
        word[0] ^= roundConstant;
        roundConstant = AesByte.double(roundConstant);
      }

      if (substituteOnly) {
        word.set(word.map(AesByte.substitute));
      }

      for (let index = 0; index < WORD_BYTES; index += 1) {
        bytes[offset + index] = bytes[offset - keyBytes + index] ^ word[index];
      }
    }

    return some({ [expanded]: bytes, rounds });
  },

  keyByte(schedule: AesKeySchedule, offset: number): number {
    return schedule[expanded][offset];
  },
} as const;
