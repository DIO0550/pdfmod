import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { Aes, AesErrors, Rc4, Rc4Errors } from "../index";

const shortBlockBytes = 15;
const overBlockBytes = 17;
const aes192KeyBytes = 24;
const shortDoubleBlockBytes = 31;
const overDoubleBlockBytes = 33;
const shortRc4KeyBytes = 4;
const doubleBlockBytes = 32;
const blockBytes = 16;
const fillByte = 16;
const payloadByte = 61;
const byteLength = 14;
const fillByte2 = 14;
const fillByte3 = 17;

test.each([
  0,
  shortBlockBytes,
  overBlockBytes,
  aes192KeyBytes,
  shortDoubleBlockBytes,
  overDoubleBlockBytes,
])("未対応の AES 鍵長 (%i) は鍵の生成時に拒否する", (length) => {
  expect(Aes.create(new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.KeyLength,
  });
});

test.each([
  0,
  shortRc4KeyBytes,
  overBlockBytes,
])("PDF の範囲外の RC4 鍵長 (%i) は拒否する", (length) => {
  expect(Rc4.create(new Uint8Array(length))).toEqual({
    ok: false,
    error: Rc4Errors.KeyLength,
  });
});

test("RC4 を同じ鍵で別のデータに適用しても鍵ストリームの開始位置は変わらない", () => {
  const key = Rc4.create(readHexFixture("0102030405"));
  assert(key.ok);
  const input = readHexFixture("0b1621");

  const ciphertext = Rc4.transform(key.value, input);
  const actual = Rc4.transform(key.value, ciphertext);

  expect(actual).toEqual(input);
});

test.each([
  shortBlockBytes,
  overBlockBytes,
])("CBC 復号は %i バイトの IV を拒否する", (length) => {
  const doubleBlockBytes = 32;
  const blockBytes = 16;

  const aes = Aes.create(new Uint8Array(doubleBlockBytes));
  assert(aes.ok);

  const actual = Aes.decryptCbc(aes.value, {
    iv: new Uint8Array(length),
    ciphertext: new Uint8Array(blockBytes),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.IvLength });
});

test.each([
  0,
  overBlockBytes,
  shortDoubleBlockBytes,
])("CBC 復号は長さが %i バイトの暗号文を拒否する", (length) => {
  const doubleBlockBytes = 32;
  const blockBytes = 16;

  const aes = Aes.create(new Uint8Array(doubleBlockBytes));
  assert(aes.ok);

  const actual = Aes.decryptCbc(aes.value, {
    iv: new Uint8Array(blockBytes),
    ciphertext: new Uint8Array(length),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.BlockLength });
});

test("CBC 暗号化は 15 バイトの IV を拒否する", () => {
  const blockBytes = 16;

  const aes = Aes.create(new Uint8Array(blockBytes));
  assert(aes.ok);

  const actual = Aes.encryptCbc(aes.value, {
    iv: new Uint8Array(shortBlockBytes),
    plaintext: new Uint8Array(blockBytes),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.IvLength });
});

test("CBC 暗号化はブロックの途中で終わる平文を拒否する", () => {
  const blockBytes = 16;

  const aes = Aes.create(new Uint8Array(blockBytes));
  assert(aes.ok);

  const actual = Aes.encryptCbc(aes.value, {
    iv: new Uint8Array(blockBytes),
    plaintext: new Uint8Array(overBlockBytes),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.BlockLength });
});

test.each([
  0,
  shortBlockBytes,
  overBlockBytes,
  doubleBlockBytes,
])("ECB は1ブロックでない暗号文 (%i バイト) を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(doubleBlockBytes));
  assert(aes.ok);

  expect(Aes.decryptEcb(aes.value, new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.BlockLength,
  });
});

test.each([
  0,
  shortBlockBytes,
  blockBytes,
  shortDoubleBlockBytes,
  overDoubleBlockBytes,
])("PDF の CBC は不完全な入力 (%i バイト) を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(blockBytes));
  assert(aes.ok);

  expect(Aes.decryptPdfCbc(aes.value, new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.BlockLength,
  });
});

test.each([
  ["空の平文", new Uint8Array(blockBytes).fill(fillByte), new Uint8Array(0)],
  [
    "末尾がパディングと同じ値の平文",
    Uint8Array.of(
      payloadByte,
      1,
      ...new Uint8Array(byteLength).fill(fillByte2),
    ),
    readHexFixture("3d01"),
  ],
])("PDF の CBC は IV を読み、パディングだけ除く (%s)", (_, bytes, expected) => {
  const fillByte = 19;

  const aes = Aes.create(new Uint8Array(blockBytes));
  assert(aes.ok);
  const iv = new Uint8Array(blockBytes).fill(fillByte);
  const padded = bytes;
  const ciphertext = Aes.encryptCbc(aes.value, { iv, plaintext: padded });
  assert(ciphertext.ok);

  const input = new Uint8Array(doubleBlockBytes);
  input.set(iv);
  input.set(ciphertext.value, iv.length);

  expect(Aes.decryptPdfCbc(aes.value, input)).toEqual({
    ok: true,
    value: expected,
  });
});

test.each([
  ["ゼロ", new Uint8Array(blockBytes)],
  ["16より大きい", new Uint8Array(blockBytes).fill(fillByte3)],
  [
    "末尾の値と繰り返しが不一致",
    Uint8Array.of(...new Uint8Array(byteLength), 1, 2),
  ],
])("PDF の CBC は不正なパディングを拒否する (%s)", (_, padded) => {
  const aes = Aes.create(new Uint8Array(doubleBlockBytes));
  assert(aes.ok);
  const iv = new Uint8Array(blockBytes);
  const ciphertext = Aes.encryptCbc(aes.value, { iv, plaintext: padded });
  assert(ciphertext.ok);
  const input = new Uint8Array(doubleBlockBytes);
  input.set(ciphertext.value, iv.length);

  expect(Aes.decryptPdfCbc(aes.value, input)).toEqual({
    ok: false,
    error: AesErrors.Padding,
  });
});

test.each([
  ["AES", Aes.create],
  ["RC4", Rc4.create],
])("%s の検証済み状態は鍵材料を通常の列挙で公開しない", (_, create) => {
  const fillByte = 0xfe;

  const cipher = create(new Uint8Array(blockBytes).fill(fillByte));
  assert(cipher.ok);

  const entries = Reflect.ownKeys(cipher.value)
    .map((key) => Object.getOwnPropertyDescriptor(cipher.value, key))
    .filter((property) => property?.enumerable);

  expect(entries.some((property) => typeof property?.value === "object")).toBe(
    false,
  );
});
