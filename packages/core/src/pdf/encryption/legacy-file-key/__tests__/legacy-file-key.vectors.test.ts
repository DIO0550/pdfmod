import { assert, expect, test } from "vitest";
import { readHexFixture as hex } from "../../../../__tests__/fixtures/index";
import { Md5, Rc4 } from "../../crypto/index";
import {
  derive,
  fullPassword,
  permanent,
  r2,
  r3,
  r4,
} from "./legacy-file-key.test.helpers";

const padding = hex(
  "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
);
const userKeyRounds = 20;

test.each([
  r2,
  r2.replace("/Length 40", "/Length 128"),
])("R2 の空パスワードは /Length によらず5バイトの鍵で /U 全体と照合できる (#%#)", (entries) => {
  const { key, userKey } = derive(entries, new Uint8Array());

  assert(key.ok);
  expect(key.value).toEqual(hex("0e7b66938a"));

  const cipher = Rc4.create(key.value);
  assert(cipher.ok);
  expect(Rc4.transform(cipher.value, padding)).toEqual(userKey);
});

// pypdf の短い鍵では、16バイト全体を再ハッシュすると照合に失敗する。
const short = `/V 1 /R 3 /P -4 /EncryptMetadata false
  /O <3c482162008fafcb228b7db3c43a1090bc5b56e9b1556e89fc0656fd291f4908>
  /U <d3b1553015c7d57ed4c8a35b0f084ee928bf4e5e4e758a4164004e56fffa0108>`;
const medium = `/V 2 /R 3 /Length 64 /P -4
  /O <808b6846e0e99aee3b4dec725c7deb74982fc6c0b56891fc8add0a28ba8cdfe2>
  /U <6a5ab84c371817650499ca0001d73d7228bf4e5e4e758a4164004e56fffa0108>`;
const defaultMetadata = r4
  .replace("/EncryptMetadata false", "")
  .replace(
    "3250600e32dc6a8eae7dc501b5ba8e52",
    "e250eb5d8e3c3f343517acaccb13a1bb",
  );

test.each([
  ["V1R3 固定40ビット", short, "user", "01856e76cd"],
  ["V2R3 /Length 省略", short.replace("/V 1", "/V 2"), "user", "01856e76cd"],
  ["V2R3 64ビット", medium, "user", "b633f30b9ffd9d54"],
  ["V2R3 128ビット", r3, fullPassword, "fce7f5a95137c476e4d01a9919d26e6c"],
  ["V4R4 メタデータ平文", r4, "user", "2d3657bf2eed39f71c700423877a4e15"],
  [
    "V4R4 メタデータ暗号化",
    defaultMetadata,
    "user",
    "087edbc70b1e23180cdbf485f82f3ab3",
  ],
])("%s の鍵が既知の値に一致し /U の先頭16バイトと照合できる", (_label, entries, password, expected) => {
  const { key, userKey } = derive(entries, new TextEncoder().encode(password));

  assert(key.ok);
  expect(key.value).toEqual(hex(expected));

  // Algorithm 5。辞書の /U 後半は照合対象外。
  let prefix = Md5.digest(new Uint8Array([...padding, ...hex(permanent)]));
  for (let round = 0; round < userKeyRounds; round += 1) {
    const cipher = Rc4.create(key.value.map((byte) => byte ^ round));
    assert(cipher.ok);
    prefix = Rc4.transform(cipher.value, prefix);
  }

  expect(prefix).toEqual(userKey.subarray(0, prefix.length));
});
