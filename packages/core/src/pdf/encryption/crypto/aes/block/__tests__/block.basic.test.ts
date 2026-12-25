import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../../../__tests__/fixtures/index";
import { AesKeySchedule } from "../../key-schedule/index";
import { AesBlock } from "../index";

const plaintext = "00112233445566778899aabbccddeeff";
const ciphertextOffset = 5;

// FIPS 197（2001）付録 C.1・C.3 の単一ブロックのベクタ。
const vectors = [
  {
    algorithm: "AES-128",
    key: "000102030405060708090a0b0c0d0e0f",
    ciphertext: "69c4e0d86a7b0430d8cdb78070b4c55a",
  },
  {
    algorithm: "AES-256",
    key: "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
    ciphertext: "8ea2b7ca516745bfeafc49904b496089",
  },
];

function createBlock(key: string): AesBlock {
  const schedule = AesKeySchedule.create(readHexFixture(key));
  assert(schedule.some);

  return new AesBlock(schedule.value);
}

test.each(vectors)("$algorithm の1ブロック暗号化で規格の暗号文を返す", ({
  key,
  ciphertext,
}) => {
  const block = createBlock(key);

  const encrypted = block.encrypt(readHexFixture(plaintext));

  expect(encrypted).toEqual(readHexFixture(ciphertext));
});

test.each(vectors)("$algorithm は指定位置の1ブロックだけを復号する", ({
  key,
  ciphertext,
}) => {
  const block = createBlock(key);
  const encrypted = readHexFixture(ciphertext);
  const input = new Uint8Array(ciphertextOffset + encrypted.length + 1);
  input.set(encrypted, ciphertextOffset);

  const decrypted = block.decrypt(input, ciphertextOffset);

  expect(decrypted).toEqual(readHexFixture(plaintext));
});
