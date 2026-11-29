import { HashInput } from "../hash-input/index";

const WORD_BYTES = 4;
const WORD_BITS = 32;
const BLOCK_WORDS = HashInput.Sha256.blockBytes / WORD_BYTES;
/* oxlint-disable no-magic-numbers -- FIPS 180-4 の初期値・定数・回転量を対応する表のまま保持する。 */
const INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
  0x1f83d9ab, 0x5be0cd19,
];

// FIPS 180-4 §4.2.2 のラウンド定数。
const CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

// FIPS 180-4 §4.1.2 と §6.2.2 のシフト量・参照位置。
const Schedule = {
  Earlier: 16,
  Near: 7,
  Sigma0Offset: 15,
  Sigma1Offset: 2,
  Sigma0: [7, 18, 3],
  Sigma1: [17, 19, 10],
} as const;

const UpperSigma0 = [2, 13, 22] as const;
const UpperSigma1 = [6, 11, 25] as const;

/* oxlint-enable no-magic-numbers */

function rotateRight(word: number, count: number): number {
  return (word >>> count) | (word << (WORD_BITS - count));
}

function lowerSigma(
  word: number,
  [first, second, shift]: typeof Schedule.Sigma0 | typeof Schedule.Sigma1,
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
  [first, second, third]: typeof UpperSigma0 | typeof UpperSigma1,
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
