import { HashInput } from "../hash-input/index";

const WORD_BYTES = 4;
const WORD_BITS = 32;
const BLOCK_WORDS = HashInput.Sha256.blockBytes / WORD_BYTES;

// 規格の16進表を左上から行順に読み、1語を32ビットとして扱う。
function readWords(table: string): number[] {
  return table
    .trim()
    .split(/\s+/)
    .map((word) => Number(`0x${word}`));
}

// FIPS 180-4 §5.3.3 の H0 から H7 の順。
const INITIAL = readWords(
  "6a09e667 bb67ae85 3c6ef372 a54ff53a 510e527f 9b05688c 1f83d9ab 5be0cd19",
);

// FIPS 180-4 §4.2.2 のラウンド定数。
const CONSTANTS = readWords(`
428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5
d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174
e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da
983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967
27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85
a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070
19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3
748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2
`);

// FIPS 180-4 §4.1.2 と §6.2.2。小文字の σ は最後の項だけ右シフトする。
const Schedule = {
  Earlier: 16,
  Near: 7,
  Sigma0Offset: 15,
  Sigma1Offset: 2,
  Sigma0: { first: 7, second: 18, shift: 3 },
  Sigma1: { first: 17, second: 19, shift: 10 },
} as const;

const UpperSigma0 = { first: 2, second: 13, third: 22 } as const;
const UpperSigma1 = { first: 6, second: 11, third: 25 } as const;

function rotateRight(word: number, count: number): number {
  return (word >>> count) | (word << (WORD_BITS - count));
}

function lowerSigma(
  word: number,
  { first, second, shift }: typeof Schedule.Sigma0 | typeof Schedule.Sigma1,
): number {
  return (
    (rotateRight(word, first) ^
      rotateRight(word, second) ^
      (word >>> shift)) >>>
    0
  );
}

function upperSigma(
  word: number,
  { first, second, third }: typeof UpperSigma0 | typeof UpperSigma1,
): number {
  return (
    (rotateRight(word, first) ^
      rotateRight(word, second) ^
      rotateRight(word, third)) >>>
    0
  );
}

class Sha256Compression {
  readonly #words = new Uint32Array(CONSTANTS.length);
  readonly #state = new Uint32Array(INITIAL);

  #loadSchedule(block: DataView, offset: number): void {
    const words = this.#words;

    for (let index = 0; index < BLOCK_WORDS; index += 1) {
      words[index] = block.getUint32(offset + index * WORD_BYTES);
    }

    for (let index = BLOCK_WORDS; index < words.length; index += 1) {
      const low0 = lowerSigma(
        words[index - Schedule.Sigma0Offset],
        Schedule.Sigma0,
      );
      const low1 = lowerSigma(
        words[index - Schedule.Sigma1Offset],
        Schedule.Sigma1,
      );
      words[index] =
        words[index - Schedule.Earlier] +
        low0 +
        words[index - Schedule.Near] +
        low1;
    }
  }

  compress(block: DataView, offset: number): void {
    this.#loadSchedule(block, offset);

    const words = this.#words;
    const state = this.#state;
    let [a, b, c, d, e, f, g, h] = state;

    for (let index = 0; index < words.length; index += 1) {
      const choose = (e & f) ^ (~e & g);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t1 =
        h +
        upperSigma(e, UpperSigma1) +
        choose +
        CONSTANTS[index] +
        words[index];
      const t2 = upperSigma(a, UpperSigma0) + majority;

      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }

    const working = [a, b, c, d, e, f, g, h];
    working.forEach((word, index) => {
      state[index] += word;
    });
  }

  digest(): Uint8Array {
    const output = new Uint8Array(this.#state.length * WORD_BYTES);
    const view = new DataView(output.buffer);
    this.#state.forEach((word, index) => {
      view.setUint32(index * WORD_BYTES, word);
    });

    return output;
  }
}

export const Sha256 = {
  /** FIPS 180-4 §6.2 の32バイトダイジェストを返す。 */
  digest(input: Uint8Array): Uint8Array {
    const hash = new Sha256Compression();
    HashInput.forEachBlock(input, HashInput.Sha256, (block, offset) =>
      hash.compress(block, offset),
    );

    return hash.digest();
  },
} as const;
