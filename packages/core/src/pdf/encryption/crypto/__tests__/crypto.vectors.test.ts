import { assert, expect, test } from "vitest";
import { readHexFixture as vector } from "../../../../__tests__/fixtures/index";
import { Aes, Md5, Rc4, Sha256, Sha384, Sha512 } from "../index";

const repeatCount = 8;
const shortKeyBytes = 5;
const streamOffset = 256;
const longKeyBytes = 16;
const lastSingleBlock32 = 55;
const firstTwoBlocks32 = 56;
const fullBlock32 = 64;
const lastSingleBlock64 = 111;
const firstTwoBlocks64 = 112;
const fullBlock64 = 128;

const encoder = new TextEncoder();

// RFC 1321 Appendix A.5
test.each([
  ["", "d41d8cd98f00b204e9800998ecf8427e"],
  ["a", "0cc175b9c0f1b6a831c399e269772661"],
  ["abc", "900150983cd24fb0d6963f7d28e17f72"],
  ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
  ["abcdefghijklmnopqrstuvwxyz", "c3fcd3d76192e4007dfb496cca67e13b"],
  [
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
    "d174ab98d277d9f5a5611c2c9f419d9f",
  ],
  ["1234567890".repeat(repeatCount), "57edf4a22be3c955ac49da2e2107b67a"],
])("MD5 が RFC 1321 のダイジェストと一致する (%j)", (message, expected) => {
  expect(Md5.digest(encoder.encode(message))).toEqual(vector(expected));
});

const shortMessage = "abc";
const long32 = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
const long64 =
  "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";

test.each([
  [
    "SHA-256 / 空",
    Sha256,
    "",
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  ],
  [
    "SHA-256 / 1ブロック",
    Sha256,
    shortMessage,
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  ],
  [
    "SHA-256 / 2ブロック",
    Sha256,
    long32,
    "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
  ],
  [
    "SHA-384 / 1ブロック",
    Sha384,
    shortMessage,
    "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7",
  ],
  [
    "SHA-384 / 2ブロック",
    Sha384,
    long64,
    "09330c33f71147e83d192fc782cd1b4753111b173b3b05d22fa08086e3b0f712fcc7c71a557e2db966c3e9fa91746039",
  ],
  [
    "SHA-512 / 1ブロック",
    Sha512,
    shortMessage,
    "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
  ],
  [
    "SHA-512 / 2ブロック",
    Sha512,
    long64,
    "8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909",
  ],
])("%s のダイジェストが既知値と一致する", (_, algorithm, message, expected) => {
  expect(algorithm.digest(encoder.encode(message))).toEqual(vector(expected));
});

test.each([
  [shortKeyBytes, 0, "b2396305f03dc027ccc3524a0a1118a8"],
  [shortKeyBytes, streamOffset, "1cfcf62b03eddb641d77dfcf7f8d8c93"],
  [longKeyBytes, 0, "9ac7cc9a609d1ef7b2932899cde41b97"],
])("RC4 の %i バイト鍵が RFC 6229 の位置 %i と一致する", (length, offset, expected) => {
  const sampleLength = 16;

  const bytes = Uint8Array.from({ length }, (_, index) => index + 1);
  const key = Rc4.create(bytes);
  assert(key.ok);

  const actual = Rc4.transform(
    key.value,
    new Uint8Array(offset + sampleLength),
  );

  expect(actual.subarray(offset)).toEqual(vector(expected));
});

const ecbPlaintext = "00112233445566778899aabbccddeeff";

// FIPS 197 Appendix C の単一ブロック。
test.each([
  ["000102030405060708090a0b0c0d0e0f", "69c4e0d86a7b0430d8cdb78070b4c55a"],
  [
    "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
    "8ea2b7ca516745bfeafc49904b496089",
  ],
])("AES は FIPS 197 の ECB 暗号文を元のブロックに戻す", (secret, ciphertext) => {
  const aes = Aes.create(vector(secret));
  assert(aes.ok);

  expect(Aes.decryptEcb(aes.value, vector(ciphertext))).toEqual({
    ok: true,
    value: vector(ecbPlaintext),
  });
});

const cbcIv = "000102030405060708090a0b0c0d0e0f";
const cbcPlaintext =
  "6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51" +
  "30c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710";
const cbc128Key = "2b7e151628aed2a6abf7158809cf4f3c";
const cbc128Ciphertext =
  "7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b2" +
  "73bed6b8e3c1743b7116e69e222295163ff1caa1681fac09120eca307586e1a7";

const cbcVectors = [
  [cbc128Key, cbc128Ciphertext],
  [
    "603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4",
    "f58c4c04d6e5f1ba779eabfb5f7bfbd69cfc4e967edb808d679f777bc6702c7d" +
      "39f23369a9d9bacfa530e26304231461b2eb05e2c39be9fcda6c19078c6a9d1b",
  ],
] as const;

test.each(
  cbcVectors,
)("AES-CBC は NIST SP 800-38A の全4ブロックを復号する", (secret, ciphertext) => {
  const aes = Aes.create(vector(secret));
  assert(aes.ok);

  const actual = Aes.decryptCbc(aes.value, {
    iv: vector(cbcIv),
    ciphertext: vector(ciphertext),
  });

  expect(actual).toEqual({ ok: true, value: vector(cbcPlaintext) });
});

test.each(
  cbcVectors,
)("CBC 暗号化は鍵長ごとに NIST の暗号文と一致し、パディングを追加しない", (secret, expected) => {
  const aes = Aes.create(vector(secret));
  assert(aes.ok);

  const actual = Aes.encryptCbc(aes.value, {
    iv: vector(cbcIv),
    plaintext: vector(cbcPlaintext),
  });

  expect(actual).toEqual({ ok: true, value: vector(expected) });
});

// 期待値は 00, 01, ... の連続バイトを独立した hashlib 実装で計算した。
test.each([
  ["md5", lastSingleBlock32, Md5, "6912ee65fff2d9f9ce2508cddf8bcda0"],
  ["md5", firstTwoBlocks32, Md5, "51fdd1acda72405dfdfa03fcb85896d7"],
  ["md5", fullBlock32, Md5, "b2d3f56bc197fd985d5965079b5e7148"],
  [
    "sha256",
    lastSingleBlock32,
    Sha256,
    "463eb28e72f82e0a96c0a4cc53690c571281131f672aa229e0d45ae59b598b59",
  ],
  [
    "sha256",
    firstTwoBlocks32,
    Sha256,
    "da2ae4d6b36748f2a318f23e7ab1dfdf45acdc9d049bd80e59de82a60895f562",
  ],
  [
    "sha256",
    fullBlock32,
    Sha256,
    "fdeab9acf3710362bd2658cdc9a29e8f9c757fcf9811603a8c447cd1d9151108",
  ],
  [
    "sha384",
    lastSingleBlock64,
    Sha384,
    "f5f9fe110d809d34029de262a01b208356caec6e054c7f926b2591f6c9780579d4b59f5578c6f531a84f158a33660cef",
  ],
  [
    "sha384",
    firstTwoBlocks64,
    Sha384,
    "33ba080ec0ccb378e4e95fed3b26c23aa1a280476e007519ee47f60cd9c5c8a65d627259a9aa2fd33ca06d3c14ee5548",
  ],
  [
    "sha384",
    fullBlock64,
    Sha384,
    "ca2385773319124534111a36d0581fc3f00815e907034b90cff9c3a861e126a741d5dfcff65a417b6d7296863ac0ec17",
  ],
  [
    "sha512",
    lastSingleBlock64,
    Sha512,
    "a1a111449b198d9b1f538bad7f3fc1022b3a5b1a5e90a0bc860de8512746cbc31599e6c834de3a3235327af0b51ff57bf7acf1974a73014d9c3953812edc7c8d",
  ],
  [
    "sha512",
    firstTwoBlocks64,
    Sha512,
    "c5fbd731d19d2ae1180f001be72c2c1aaba1d7b094b3748880e24593b8e117a750e11c1bd867cc2f96dace8c8b74abd2d5c4f236be444e77d30d1916174070b9",
  ],
  [
    "sha512",
    fullBlock64,
    Sha512,
    "1dffd5e3adb71d45d2245939665521ae001a317a03720a45732ba1900ca3b8351fc5c9b4ca513eba6f80bc7b1d1fdad4abd13491cb824d61b08d8c0e1561b3f7",
  ],
])("%s は %i バイトの部分ビューで範囲外を読まない", (_, length, algorithm, expected) => {
  const fillByte = 255;

  const source = new Uint8Array(length + 2).fill(fillByte);
  const input = source.subarray(1, 1 + length);
  input.set(Uint8Array.from({ length }, (_, index) => index));

  expect(algorithm.digest(input)).toEqual(vector(expected));
});
