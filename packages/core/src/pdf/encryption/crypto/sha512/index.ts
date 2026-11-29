import { HashInput } from "../hash-input/index";

const WORD_BYTES = 8;
const WORD_BITS = 64;
const BIG_WORD_BITS = 64n;
const SHA384_WORDS = 6;
const SHA512_WORDS = 8;
type DigestWords = typeof SHA384_WORDS | typeof SHA512_WORDS;
const BLOCK_WORDS = HashInput.Sha512.blockBytes / WORD_BYTES;

/* oxlint-disable no-magic-numbers -- FIPS 180-4 の初期値・定数・回転量を対応する表のまま保持する。 */
// FIPS 180-4 §4.2.3 のラウンド定数。
const CONSTANTS = [
  0x428a2f98d728ae22n,
  0x7137449123ef65cdn,
  0xb5c0fbcfec4d3b2fn,
  0xe9b5dba58189dbbcn,
  0x3956c25bf348b538n,
  0x59f111f1b605d019n,
  0x923f82a4af194f9bn,
  0xab1c5ed5da6d8118n,
  0xd807aa98a3030242n,
  0x12835b0145706fben,
  0x243185be4ee4b28cn,
  0x550c7dc3d5ffb4e2n,
  0x72be5d74f27b896fn,
  0x80deb1fe3b1696b1n,
  0x9bdc06a725c71235n,
  0xc19bf174cf692694n,
  0xe49b69c19ef14ad2n,
  0xefbe4786384f25e3n,
  0x0fc19dc68b8cd5b5n,
  0x240ca1cc77ac9c65n,
  0x2de92c6f592b0275n,
  0x4a7484aa6ea6e483n,
  0x5cb0a9dcbd41fbd4n,
  0x76f988da831153b5n,
  0x983e5152ee66dfabn,
  0xa831c66d2db43210n,
  0xb00327c898fb213fn,
  0xbf597fc7beef0ee4n,
  0xc6e00bf33da88fc2n,
  0xd5a79147930aa725n,
  0x06ca6351e003826fn,
  0x142929670a0e6e70n,
  0x27b70a8546d22ffcn,
  0x2e1b21385c26c926n,
  0x4d2c6dfc5ac42aedn,
  0x53380d139d95b3dfn,
  0x650a73548baf63den,
  0x766a0abb3c77b2a8n,
  0x81c2c92e47edaee6n,
  0x92722c851482353bn,
  0xa2bfe8a14cf10364n,
  0xa81a664bbc423001n,
  0xc24b8b70d0f89791n,
  0xc76c51a30654be30n,
  0xd192e819d6ef5218n,
  0xd69906245565a910n,
  0xf40e35855771202an,
  0x106aa07032bbd1b8n,
  0x19a4c116b8d2d0c8n,
  0x1e376c085141ab53n,
  0x2748774cdf8eeb99n,
  0x34b0bcb5e19b48a8n,
  0x391c0cb3c5c95a63n,
  0x4ed8aa4ae3418acbn,
  0x5b9cca4f7763e373n,
  0x682e6ff3d6b2b8a3n,
  0x748f82ee5defb2fcn,
  0x78a5636f43172f60n,
  0x84c87814a1f0ab72n,
  0x8cc702081a6439ecn,
  0x90befffa23631e28n,
  0xa4506cebde82bde9n,
  0xbef9a3f7b2c67915n,
  0xc67178f2e372532bn,
  0xca273eceea26619cn,
  0xd186b8c721c0c207n,
  0xeada7dd6cde0eb1en,
  0xf57d4f7fee6ed178n,
  0x06f067aa72176fban,
  0x0a637dc5a2c898a6n,
  0x113f9804bef90daen,
  0x1b710b35131c471bn,
  0x28db77f523047d84n,
  0x32caab7b40c72493n,
  0x3c9ebe0a15c9bebcn,
  0x431d67c49c100d4cn,
  0x4cc5d4becb3e42b6n,
  0x597f299cfc657e2an,
  0x5fcb6fab3ad6faecn,
  0x6c44198c4a475817n,
];

// FIPS 180-4 §5.3.4–5.3.5。SHA-384 は開始状態から異なる。
const SHA384_INITIAL = [
  0xcbbb9d5dc1059ed8n,
  0x629a292a367cd507n,
  0x9159015a3070dd17n,
  0x152fecd8f70e5939n,
  0x67332667ffc00b31n,
  0x8eb44a8768581511n,
  0xdb0c2e0d64f98fa7n,
  0x47b5481dbefa4fa4n,
];

const SHA512_INITIAL = [
  0x6a09e667f3bcc908n,
  0xbb67ae8584caa73bn,
  0x3c6ef372fe94f82bn,
  0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n,
  0x9b05688c2b3e6c1fn,
  0x1f83d9abfb41bd6bn,
  0x5be0cd19137e2179n,
];

const Schedule = {
  Earlier: 16,
  Near: 7,
  Sigma0Offset: 15,
  Sigma1Offset: 2,
  Sigma0: [1n, 8n, 7n],
  Sigma1: [19n, 61n, 6n],
} as const;

const UpperSigma0 = [28n, 34n, 39n] as const;
const UpperSigma1 = [14n, 18n, 41n] as const;

/* oxlint-enable no-magic-numbers */

function rotateRight(word: bigint, count: bigint): bigint {
  return BigInt.asUintN(
    WORD_BITS,
    (word >> count) | (word << (BIG_WORD_BITS - count)),
  );
}

function lowerSigma(
  word: bigint,
  [first, second, shift]: typeof Schedule.Sigma0 | typeof Schedule.Sigma1,
): bigint {
  return rotateRight(word, first) ^ rotateRight(word, second) ^ (word >> shift);
}

function upperSigma(
  word: bigint,
  [first, second, third]: typeof UpperSigma0 | typeof UpperSigma1,
): bigint {
  return (
    rotateRight(word, first) ^
    rotateRight(word, second) ^
    rotateRight(word, third)
  );
}

class Sha512Compression {
  readonly #words = new BigUint64Array(CONSTANTS.length);
  readonly #state: BigUint64Array;

  constructor(initial: readonly bigint[]) {
    this.#state = new BigUint64Array(initial);
  }

  #loadSchedule(block: DataView, offset: number): void {
    const words = this.#words;

    for (let index = 0; index < BLOCK_WORDS; index += 1) {
      words[index] = block.getBigUint64(offset + index * WORD_BYTES);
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
      e = BigInt.asUintN(WORD_BITS, d + t1);
      d = c;
      c = b;
      b = a;
      a = BigInt.asUintN(WORD_BITS, t1 + t2);
    }

    const working = [a, b, c, d, e, f, g, h];
    working.forEach((word, index) => {
      state[index] += word;
    });
  }

  digest(wordCount: DigestWords): Uint8Array {
    const output = new Uint8Array(wordCount * WORD_BYTES);
    const view = new DataView(output.buffer);

    for (let index = 0; index < wordCount; index += 1) {
      view.setBigUint64(index * WORD_BYTES, this.#state[index]);
    }

    return output;
  }
}

function digest(
  input: Uint8Array,
  initial: readonly bigint[],
  wordCount: DigestWords,
): Uint8Array {
  const hash = new Sha512Compression(initial);
  HashInput.forEachBlock(input, HashInput.Sha512, (block, offset) =>
    hash.compress(block, offset),
  );

  return hash.digest(wordCount);
}

export const Sha384 = {
  /** FIPS 180-4 §6.5 の48バイトダイジェストを返す。 */
  digest(input: Uint8Array): Uint8Array {
    return digest(input, SHA384_INITIAL, SHA384_WORDS);
  },
} as const;

export const Sha512 = {
  /** FIPS 180-4 §6.4 の64バイトダイジェストを返す。 */
  digest(input: Uint8Array): Uint8Array {
    return digest(input, SHA512_INITIAL, SHA512_WORDS);
  },
} as const;
