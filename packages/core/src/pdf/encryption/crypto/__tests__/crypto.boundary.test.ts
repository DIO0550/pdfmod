import { assert, expect, test } from "vitest";
import { Aes, AesErrors, Rc4, Rc4Errors } from "../index";

test.each([
  0, 15, 17, 24, 31, 33,
])("未対応の AES 鍵長 (%i) は鍵の生成時に拒否する", (length) => {
  expect(Aes.create(new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.KeyLength,
  });
});

test.each([0, 4, 17])("PDF の範囲外の RC4 鍵長 (%i) は拒否する", (length) => {
  expect(Rc4.create(new Uint8Array(length))).toEqual({
    ok: false,
    error: Rc4Errors.KeyLength,
  });
});

test("RC4 を同じ鍵で別のデータに適用しても鍵ストリームの開始位置は変わらない", () => {
  const key = Rc4.create(Uint8Array.of(1, 2, 3, 4, 5));
  assert(key.ok);
  const input = Uint8Array.of(11, 22, 33);

  const ciphertext = Rc4.transform(key.value, input);
  const actual = Rc4.transform(key.value, ciphertext);

  expect(actual).toEqual(input);
});

test.each([15, 17])("CBC 復号は %i バイトの IV を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(32));
  assert(aes.ok);

  const actual = Aes.decryptCbc(aes.value, {
    iv: new Uint8Array(length),
    ciphertext: new Uint8Array(16),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.IvLength });
});

test.each([
  0, 17, 31,
])("CBC 復号は長さが %i バイトの暗号文を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(32));
  assert(aes.ok);

  const actual = Aes.decryptCbc(aes.value, {
    iv: new Uint8Array(16),
    ciphertext: new Uint8Array(length),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.BlockLength });
});

test("CBC 暗号化は 15 バイトの IV を拒否する", () => {
  const aes = Aes.create(new Uint8Array(16));
  assert(aes.ok);

  const actual = Aes.encryptCbc(aes.value, {
    iv: new Uint8Array(15),
    plaintext: new Uint8Array(16),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.IvLength });
});

test("CBC 暗号化はブロックの途中で終わる平文を拒否する", () => {
  const aes = Aes.create(new Uint8Array(16));
  assert(aes.ok);

  const actual = Aes.encryptCbc(aes.value, {
    iv: new Uint8Array(16),
    plaintext: new Uint8Array(17),
  });

  expect(actual).toEqual({ ok: false, error: AesErrors.BlockLength });
});

test.each([
  0, 15, 17, 32,
])("ECB は1ブロックでない暗号文 (%i バイト) を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(32));
  assert(aes.ok);

  expect(Aes.decryptEcb(aes.value, new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.BlockLength,
  });
});

test.each([
  0, 15, 16, 31, 33,
])("PDF の CBC は不完全な入力 (%i バイト) を拒否する", (length) => {
  const aes = Aes.create(new Uint8Array(16));
  assert(aes.ok);

  expect(Aes.decryptPdfCbc(aes.value, new Uint8Array(length))).toEqual({
    ok: false,
    error: AesErrors.BlockLength,
  });
});

test.each([
  ["空の平文", new Uint8Array(16).fill(16), new Uint8Array(0)],
  [
    "末尾がパディングと同じ値の平文",
    Uint8Array.of(61, 1, ...new Uint8Array(14).fill(14)),
    Uint8Array.of(61, 1),
  ],
])("PDF の CBC は IV を読み、パディングだけ除く (%s)", (_, bytes, expected) => {
  const aes = Aes.create(new Uint8Array(16));
  assert(aes.ok);
  const iv = new Uint8Array(16).fill(19);
  const padded = bytes;
  const ciphertext = Aes.encryptCbc(aes.value, { iv, plaintext: padded });
  assert(ciphertext.ok);

  const input = new Uint8Array(32);
  input.set(iv);
  input.set(ciphertext.value, iv.length);

  expect(Aes.decryptPdfCbc(aes.value, input)).toEqual({
    ok: true,
    value: expected,
  });
});

test.each([
  ["ゼロ", new Uint8Array(16)],
  ["16より大きい", new Uint8Array(16).fill(17)],
  ["末尾の値と繰り返しが不一致", Uint8Array.of(...new Uint8Array(14), 1, 2)],
])("PDF の CBC は不正なパディングを拒否する (%s)", (_, padded) => {
  const aes = Aes.create(new Uint8Array(32));
  assert(aes.ok);
  const iv = new Uint8Array(16);
  const ciphertext = Aes.encryptCbc(aes.value, { iv, plaintext: padded });
  assert(ciphertext.ok);
  const input = new Uint8Array(32);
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
  const cipher = create(new Uint8Array(16).fill(0xfe));
  assert(cipher.ok);

  const entries = Reflect.ownKeys(cipher.value)
    .map((key) => Object.getOwnPropertyDescriptor(cipher.value, key))
    .filter((property) => property?.enumerable);

  expect(entries.some((property) => typeof property?.value === "object")).toBe(
    false,
  );
});
