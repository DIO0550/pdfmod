import { HashInput } from "../hash-input/index";

const WORD_BYTES = 4;
const WORD_BITS = 32;

// 規格の16進表を左上から行順に読み、1語を32ビットとして扱う。
function readWords(table: string): number[] {
  return table
    .trim()
    .split(/\s+/)
    .map((word) => Number(`0x${word}`));
}

// RFC 1321 §3.3 のレジスタ A, B, C, D 順。
const INITIAL = readWords("67452301 efcdab89 98badcfe 10325476");

// RFC 1321 §3.4。入力語は左からステップ順。回転数は更新するレジスタの順で繰り返す。
const ROUNDS = [
  {
    mix: "F",
    shifts: Object.values({ A: 7, D: 12, C: 17, B: 22 }),
    words: "0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15".split(" ").map(Number),
  },
  {
    mix: "G",
    shifts: Object.values({ A: 5, D: 9, C: 14, B: 20 }),
    words: "1 6 11 0 5 10 15 4 9 14 3 8 13 2 7 12".split(" ").map(Number),
  },
  {
    mix: "H",
    shifts: Object.values({ A: 4, D: 11, C: 16, B: 23 }),
    words: "5 8 11 14 1 4 7 10 13 0 3 6 9 12 15 2".split(" ").map(Number),
  },
  {
    mix: "I",
    shifts: Object.values({ A: 6, D: 10, C: 15, B: 21 }),
    words: "0 7 14 5 12 3 10 1 8 15 6 13 4 11 2 9".split(" ").map(Number),
  },
] as const;

// RFC 1321 §3.4 のステップ定数。
const STEP_CONSTANTS = readWords(`
d76aa478 e8c7b756 242070db c1bdceee f57c0faf 4787c62a a8304613 fd469501
698098d8 8b44f7af ffff5bb1 895cd7be 6b901122 fd987193 a679438e 49b40821
f61e2562 c040b340 265e5a51 e9b6c7aa d62f105d 02441453 d8a1e681 e7d3fbc8
21e1cde6 c33707d6 f4d50d87 455a14ed a9e3e905 fcefa3f8 676f02d9 8d2a4c8a
fffa3942 8771f681 6d9d6122 fde5380c a4beea44 4bdecfa9 f6bb4b60 bebfbc70
289b7ec6 eaa127fa d4ef3085 04881d05 d9d4d039 e6db99e5 1fa27cf8 c4ac5665
f4292244 432aff97 ab9423a7 fc93a039 655b59c3 8f0ccc92 ffeff47d 85845dd1
6fa87e4f fe2ce6e0 a3014314 4e0811a1 f7537e82 bd3af235 2ad7d2bb eb86d391
`);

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
