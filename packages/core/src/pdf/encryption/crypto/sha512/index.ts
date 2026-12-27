import { HashInput } from "../hash-input/index";

const WORD_BYTES = 8;
const WORD_BITS = 64;
const BIG_WORD_BITS = 64n;
const SHA384_WORDS = 6;
const SHA512_WORDS = 8;
type DigestWords = typeof SHA384_WORDS | typeof SHA512_WORDS;
const BLOCK_WORDS = HashInput.Sha512.blockBytes / WORD_BYTES;

// 規格の16進表を左上から行順に読み、1語を64ビットとして扱う。
function readWords(table: string): bigint[] {
  return table
    .trim()
    .split(/\s+/)
    .map((word) => BigInt(`0x${word}`));
}

// FIPS 180-4 §4.2.3 のラウンド定数。
const CONSTANTS = readWords(`
428a2f98d728ae22 7137449123ef65cd b5c0fbcfec4d3b2f e9b5dba58189dbbc
3956c25bf348b538 59f111f1b605d019 923f82a4af194f9b ab1c5ed5da6d8118
d807aa98a3030242 12835b0145706fbe 243185be4ee4b28c 550c7dc3d5ffb4e2
72be5d74f27b896f 80deb1fe3b1696b1 9bdc06a725c71235 c19bf174cf692694
e49b69c19ef14ad2 efbe4786384f25e3 0fc19dc68b8cd5b5 240ca1cc77ac9c65
2de92c6f592b0275 4a7484aa6ea6e483 5cb0a9dcbd41fbd4 76f988da831153b5
983e5152ee66dfab a831c66d2db43210 b00327c898fb213f bf597fc7beef0ee4
c6e00bf33da88fc2 d5a79147930aa725 06ca6351e003826f 142929670a0e6e70
27b70a8546d22ffc 2e1b21385c26c926 4d2c6dfc5ac42aed 53380d139d95b3df
650a73548baf63de 766a0abb3c77b2a8 81c2c92e47edaee6 92722c851482353b
a2bfe8a14cf10364 a81a664bbc423001 c24b8b70d0f89791 c76c51a30654be30
d192e819d6ef5218 d69906245565a910 f40e35855771202a 106aa07032bbd1b8
19a4c116b8d2d0c8 1e376c085141ab53 2748774cdf8eeb99 34b0bcb5e19b48a8
391c0cb3c5c95a63 4ed8aa4ae3418acb 5b9cca4f7763e373 682e6ff3d6b2b8a3
748f82ee5defb2fc 78a5636f43172f60 84c87814a1f0ab72 8cc702081a6439ec
90befffa23631e28 a4506cebde82bde9 bef9a3f7b2c67915 c67178f2e372532b
ca273eceea26619c d186b8c721c0c207 eada7dd6cde0eb1e f57d4f7fee6ed178
06f067aa72176fba 0a637dc5a2c898a6 113f9804bef90dae 1b710b35131c471b
28db77f523047d84 32caab7b40c72493 3c9ebe0a15c9bebc 431d67c49c100d4c
4cc5d4becb3e42b6 597f299cfc657e2a 5fcb6fab3ad6faec 6c44198c4a475817
`);

// FIPS 180-4 §5.3.4–5.3.5。SHA-384 は開始状態から異なる。
const SHA384_INITIAL = readWords(`
cbbb9d5dc1059ed8 629a292a367cd507 9159015a3070dd17 152fecd8f70e5939
67332667ffc00b31 8eb44a8768581511 db0c2e0d64f98fa7 47b5481dbefa4fa4
`);

const SHA512_INITIAL = readWords(`
6a09e667f3bcc908 bb67ae8584caa73b 3c6ef372fe94f82b a54ff53a5f1d36f1
510e527fade682d1 9b05688c2b3e6c1f 1f83d9abfb41bd6b 5be0cd19137e2179
`);

// FIPS 180-4 §4.1。小文字の σ は最後の項だけ右シフトする。
const Schedule = {
  Earlier: 16,
  Near: 7,
  Sigma0Offset: 15,
  Sigma1Offset: 2,
  Sigma0: { first: 1n, second: 8n, shift: 7n },
  Sigma1: { first: 19n, second: 61n, shift: 6n },
} as const;

const UpperSigma0 = { first: 28n, second: 34n, third: 39n } as const;
const UpperSigma1 = { first: 14n, second: 18n, third: 41n } as const;

function rotateRight(word: bigint, count: bigint): bigint {
  return BigInt.asUintN(
    WORD_BITS,
    (word >> count) | (word << (BIG_WORD_BITS - count)),
  );
}

function lowerSigma(
  word: bigint,
  { first, second, shift }: typeof Schedule.Sigma0 | typeof Schedule.Sigma1,
): bigint {
  return rotateRight(word, first) ^ rotateRight(word, second) ^ (word >> shift);
}

function upperSigma(
  word: bigint,
  { first, second, third }: typeof UpperSigma0 | typeof UpperSigma1,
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
