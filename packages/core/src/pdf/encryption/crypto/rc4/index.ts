import { err, ok, type Result } from "../../../../utils/result/index";
import type { ValueOf } from "../../../../utils/types/utility-type";

const MIN_KEY_BYTES = 5;
const MAX_KEY_BYTES = 16;
const TABLE_SIZE = 256;
const BYTE_MASK = TABLE_SIZE - 1;

const transformBytes = Symbol("RC4 のバイト列変換");

/** PDF の鍵から生成された変換。文字列・ストリームごとに先頭から適用する。 */
export type Rc4 = {
  readonly [transformBytes]: (input: Uint8Array) => Uint8Array;
};

export const Rc4Errors = {
  KeyLength: "INVALID_RC4_KEY_LENGTH",
} as const;
export type Rc4Error = ValueOf<typeof Rc4Errors>;

function transform(
  initialPermutation: Uint8Array,
  input: Uint8Array,
): Uint8Array {
  const table = initialPermutation.slice();
  const output = new Uint8Array(input.length);
  let i = 0;
  let j = 0;

  for (let offset = 0; offset < input.length; offset += 1) {
    i = (i + 1) & BYTE_MASK;
    const current = table[i];
    j = (j + current) & BYTE_MASK;
    table[i] = table[j];
    table[j] = current;

    const streamByte = table[(table[i] + current) & BYTE_MASK];
    output[offset] = input[offset] ^ streamByte;
  }

  return output;
}

export const Rc4 = {
  /** PDF が許容する5〜16バイトの鍵から、鍵スケジューリング済みの RC4 を作る。 */
  create(key: Uint8Array): Result<Rc4, Rc4Error> {
    const invalidKey = key.length < MIN_KEY_BYTES || key.length > MAX_KEY_BYTES;

    if (invalidKey) {
      return err(Rc4Errors.KeyLength);
    }

    const table = Uint8Array.from({ length: TABLE_SIZE }, (_, index) => index);
    let j = 0;

    for (let i = 0; i < table.length; i += 1) {
      const current = table[i];
      j = (j + current + key[i % key.length]) & BYTE_MASK;
      table[i] = table[j];
      table[j] = current;
    }

    // 機密の置換表はクロージャーに保持し、返す値から参照・列挙させない。
    return ok({
      [transformBytes]: (input: Uint8Array) => transform(table, input),
    });
  },

  /** 入力の先頭から鍵ストリームを XOR する。暗号化・復号は同じ変換を使う。 */
  transform(cipher: Rc4, input: Uint8Array): Uint8Array {
    return cipher[transformBytes](input);
  },
} as const;
