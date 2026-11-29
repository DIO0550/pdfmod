import { HashInput } from "../hash-input/index";

const WORD_BYTES = 4;
const WORD_BITS = 32;
/* oxlint-disable no-magic-numbers -- RFC 1321 が定める入力順・回転数・ワード定数を表として保持する。 */
const INITIAL = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476] as const;

// RFC 1321 §3.4 の入力ワード順とローテーション。
const ROUNDS = [
  {
    mix: "F",
    shifts: [7, 12, 17, 22],
    words: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  },
  {
    mix: "G",
    shifts: [5, 9, 14, 20],
    words: [1, 6, 11, 0, 5, 10, 15, 4, 9, 14, 3, 8, 13, 2, 7, 12],
  },
  {
    mix: "H",
    shifts: [4, 11, 16, 23],
    words: [5, 8, 11, 14, 1, 4, 7, 10, 13, 0, 3, 6, 9, 12, 15, 2],
  },
  {
    mix: "I",
    shifts: [6, 10, 15, 21],
    words: [0, 7, 14, 5, 12, 3, 10, 1, 8, 15, 6, 13, 4, 11, 2, 9],
  },
] as const;

// RFC 1321 §3.4 のステップ定数。
const STEP_CONSTANTS = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a,
  0xa8304613, 0xfd469501, 0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be,
  0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821, 0xf61e2562, 0xc040b340,
  0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8,
  0x676f02d9, 0x8d2a4c8a, 0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
  0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70, 0x289b7ec6, 0xeaa127fa,
  0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92,
  0xffeff47d, 0x85845dd1, 0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1,
  0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
];

/* oxlint-enable no-magic-numbers */

function mixWord(
  operation: (typeof ROUNDS)[number]["mix"],
  words: { readonly b: number; readonly c: number; readonly d: number },
): number {
  const { b, c, d } = words;

  switch (operation) {
    case "F":
      return (b & c) | (~b & d);
    case "G":
      return (b & d) | (c & ~d);
    case "H":
      return b ^ c ^ d;
    case "I":
      return c ^ (b | ~d);
  }
}

class Md5Compression {
  readonly #state = new Uint32Array(INITIAL);

  compress(block: DataView, offset: number): void {
    const state = this.#state;
    let [a, b, c, d] = state;
    let step = 0;

    for (const round of ROUNDS) {
      for (const [index, word] of round.words.entries()) {
        const message = block.getUint32(offset + word * WORD_BYTES, true);
        const shift = round.shifts[index % round.shifts.length];
        const sum =
          a + mixWord(round.mix, { b, c, d }) + message + STEP_CONSTANTS[step];
        const rotated = (sum << shift) | (sum >>> (WORD_BITS - shift));

        a = d;
        d = c;
        c = b;
        b = (b + rotated) >>> 0;
        step += 1;
      }
    }

    const working = [a, b, c, d];
    working.forEach((word, index) => {
      state[index] += word;
    });
  }

  digest(): Uint8Array {
    const output = new Uint8Array(this.#state.length * WORD_BYTES);
    const view = new DataView(output.buffer);
    this.#state.forEach((word, index) => {
      view.setUint32(index * WORD_BYTES, word, true);
    });

    return output;
  }
}

export const Md5 = {
  /** RFC 1321 の16バイトダイジェストを返す。旧式 PDF の互換処理専用。 */
  digest(input: Uint8Array): Uint8Array {
    const hash = new Md5Compression();
    HashInput.forEachBlock(input, HashInput.Md5, (block, offset) =>
      hash.compress(block, offset),
    );

    return hash.digest();
  },
} as const;
