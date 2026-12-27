import { expect, test } from "vitest";
import { readHexFixture as hex } from "../../../../__tests__/fixtures/index";
import { err, ok } from "../../../../utils/result/index";
import {
  derive,
  fullPassword,
  permanent,
  r2,
  r3,
  r4,
} from "./legacy-file-key.test.helpers";

const empty = new Uint8Array();
const encoder = new TextEncoder();
const tooShort = 31;
const tooLong = 33;

test("符号なしの /P 4294963904 でも -3392 と同じ鍵を得る", () => {
  const entries = r4.replace("/P -3392", "/P 4294963904");

  const { key } = derive(entries, encoder.encode("user"));

  expect(key).toEqual(ok(hex("2d3657bf2eed39f71c700423877a4e15")));
});

test("更新後の /ID 第2要素は鍵に影響しない", () => {
  const { key } = derive(r2, empty, `/ID [<${permanent}> (updated)]`);

  expect(key).toEqual(ok(hex("0e7b66938a")));
});

test("空の永続 ID は長さ0のバイト列として使う", () => {
  const { key } = derive(r2, empty, "/ID [<> ()]");

  expect(key).toEqual(ok(hex("c1dcdca02b")));
});

test("/ID 自体が欠けていれば導出できない", () => {
  const { key } = derive(r2, empty, "");

  expect(key).toEqual(err({ code: "MISSING_FILE_ID" }));
});

test("パスワードの33バイト目以降は鍵に影響しない", () => {
  const password = new Uint8Array([
    ...encoder.encode(fullPassword),
    ...hex("00ff6578747261"),
  ]);

  const { key } = derive(r3, password);

  expect(key).toEqual(ok(hex("fce7f5a95137c476e4d01a9919d26e6c")));
});

test.each([
  tooShort,
  tooLong,
])("/O が %i バイトなら実際の長さを返す", (actual) => {
  const entries = `/V 1 /R 2 /P -4 /O <${"00".repeat(actual)}> /U ()`;

  const { key } = derive(entries, empty);

  expect(key).toEqual(err({ code: "INVALID_OWNER_KEY_LENGTH", actual }));
});

test.each(["5", "6"])("R%s は Algorithm 2 の対象外になる", (revision) => {
  const entries = `/V 5 /R ${revision} /P -4 /CF << >> /O () /U () /OE () /UE () /Perms ()`;

  const { key } = derive(entries, empty);

  expect(key).toEqual(err({ code: "UNSUPPORTED_REVISION" }));
});
