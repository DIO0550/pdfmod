import { err, ok, type Result } from "../../../../utils/result/index";
import { Aes, Sha256, Sha384, Sha512 } from "../../crypto/index";
import type { V5R5, V5R6 } from "../../standard-algorithm/index";

const MAX_PASSWORD_BYTES = 127;
const BLOCK_BYTES = 16;
const OUTPUT_BYTES = 32;
const LONGEST_DIGEST_BYTES = 64;
const COPIES = 64;
const MIN_ROUNDS = 64;
const ROUND_OFFSET = 32;
const algorithms = [Sha256, Sha384, Sha512] as const;

export type PasswordHash = {
  readonly revision: (V5R5 | V5R6)["kind"];
  readonly password: Uint8Array;
  readonly userSuffix: Uint8Array;
};

type Digest = Result<Uint8Array, { readonly code: "INVALID_HASH_INPUT" }>;

function nextDigest(encrypted: Uint8Array): Uint8Array {
  // 256 ≡ 1 (mod 3) なので先頭16バイトの和で同じ余りを得られる。Number への128ビット変換は精度を失う。
  let sum = 0;
  for (let index = 0; index < BLOCK_BYTES; index += 1) {
    sum += encrypted[index];
  }

  return algorithms[sum % algorithms.length].digest(encrypted);
}

function hardenedHash(input: PasswordHash, initial: Uint8Array): Digest {
  const { password, userSuffix } = input;
  const capacity =
    (password.length + LONGEST_DIGEST_BYTES + userSuffix.length) * COPIES;
  const work = new Uint8Array(capacity);
  let hash = initial;

  for (let round = 1; ; round += 1) {
    // 次の入力には SHA-384・512 も全長が必要。先頭32バイトへの切り詰めは最終回だけ行う。
    const width = password.length + hash.length + userSuffix.length;
    const plaintext = work.subarray(0, width * COPIES);
    plaintext.set(password);
    plaintext.set(hash, password.length);
    plaintext.set(userSuffix, password.length + hash.length);

    for (let offset = width; offset < plaintext.length; offset += width) {
      plaintext.copyWithin(offset, 0, width);
    }

    const cipher = Aes.create(hash.subarray(0, BLOCK_BYTES));

    if (!cipher.ok) {
      return err({ code: "INVALID_HASH_INPUT" });
    }

    const encrypted = Aes.encryptCbc(cipher.value, {
      iv: hash.subarray(BLOCK_BYTES, OUTPUT_BYTES),
      plaintext,
    });

    if (!encrypted.ok) {
      return err({ code: "INVALID_HASH_INPUT" });
    }

    const bytes = encrypted.value;
    hash = nextDigest(bytes);
    const last = bytes[bytes.length - 1];
    const complete = round >= MIN_ROUNDS && round >= last + ROUND_OFFSET;

    if (complete) {
      return ok(hash.slice(0, OUTPUT_BYTES));
    }
  }
}

export const PasswordHash = {
  /** SASLprep 済みの文字列を UTF-8 にし、途中で切れる文字の先頭バイトも残す。 */
  create(input: {
    readonly revision: PasswordHash["revision"];
    readonly preparedPassword: string;
    readonly userSuffix: Uint8Array;
  }): PasswordHash {
    const { revision, preparedPassword, userSuffix } = input;
    // 127番目の符号単位がサロゲートペアの先頭でも、置換文字に変換されない範囲まで読む。
    const prefix = preparedPassword.slice(0, MAX_PASSWORD_BYTES + 1);
    const password = new TextEncoder()
      .encode(prefix)
      .subarray(0, MAX_PASSWORD_BYTES);

    return { revision, password, userSuffix };
  },

  /** 検証用または鍵用のソルトを加え、R6 だけ Algorithm 2.B で反復する。 */
  digest(input: PasswordHash, salt: Uint8Array): Digest {
    const { password, userSuffix } = input;
    const bytes = new Uint8Array(
      password.length + salt.length + userSuffix.length,
    );
    bytes.set(password);
    bytes.set(salt, password.length);
    bytes.set(userSuffix, password.length + salt.length);

    const initial = Sha256.digest(bytes);

    if (input.revision === "V5R5") {
      return ok(initial);
    }

    return hardenedHash(input, initial);
  },
} as const;
