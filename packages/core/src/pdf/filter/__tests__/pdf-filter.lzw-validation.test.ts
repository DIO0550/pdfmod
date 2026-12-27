import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../__tests__/fixtures/index";
import type { PdfValue } from "../../types/pdf-types/index";
import { PdfFilter } from "../index";
import { lzwFixture } from "./lzw.test.helpers";

const clearCode = 256;
const firstDictionaryCode = 258;
const endCode = 257;
const literalA = 65;
const secondDictionaryCode = 259;
const fractionalLimit = 0.5;

test.each([
  { label: "空入力", data: new Uint8Array() },
  { label: "不完全なコード", data: readHexFixture("80") },
  { label: "EOD がない", data: readHexFixture("801040") },
])("LZW の $label は展開エラーになる", async ({ data }) => {
  const result = await PdfFilter.decode(data, "LZWDecode");
  assert(!result.ok);
  expect(result.error).toMatchObject({
    code: "LZWDECODE_FAILED",
    message: expect.stringContaining("EOD"),
  });
});

test.each([
  [clearCode, firstDictionaryCode, endCode],
  [clearCode, literalA, secondDictionaryCode, endCode],
  [
    clearCode,
    literalA,
    firstDictionaryCode,
    clearCode,
    firstDictionaryCode,
    endCode,
  ],
])("LZW で復元できない未登録コード %j は展開エラーになる", async (...codes) => {
  const result = await PdfFilter.decode(
    lzwFixture([{ width: 9, codes }]),
    "LZWDecode",
  );
  assert(!result.ok);
  expect(result.error).toMatchObject({
    code: "LZWDECODE_FAILED",
    message: expect.stringContaining("Invalid LZW code"),
  });
});

test.each<PdfValue>([
  { type: "integer", value: -1 },
  { type: "integer", value: 2 },
  { type: "real", value: 0.5 },
  { type: "name", value: "1" },
  { type: "null" },
])("不正な EarlyChange %j は展開エラーになる", async (entry) => {
  const result = await PdfFilter.decode(readHexFixture("804040"), "LZWDecode", {
    decodeParms: new Map([["EarlyChange", entry]]),
  });
  assert(!result.ok);
  expect(result.error).toMatchObject({
    code: "LZWDECODE_FAILED",
    message: expect.stringContaining("EarlyChange"),
  });
});

test.each([
  0,
  -1,
  fractionalLimit,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.MAX_SAFE_INTEGER + 1,
])("LZW の不正な展開上限 %j を拒否する", async (maxDecompressedSize) => {
  const result = await PdfFilter.decode(readHexFixture("804040"), "LZWDecode", {
    maxDecompressedSize,
  });
  assert(!result.ok);
  expect(result.error).toMatchObject({
    code: "LZWDECODE_FAILED",
    message: expect.stringContaining("maxDecompressedSize"),
  });
});

test("LZW の特殊コードによる出力が上限を超えたらエラーになる", async () => {
  const result = await PdfFilter.decode(
    readHexFixture("8010605010"),
    "LZWDecode",
    { maxDecompressedSize: 2 },
  );
  assert(!result.ok);
  expect(result.error).toEqual({
    code: "LZWDECODE_FAILED",
    message: "Decompressed size exceeds limit of 2 bytes",
  });
});

test("LZW の出力サイズが上限と等しければ展開できる", async () => {
  const result = await PdfFilter.decode(
    readHexFixture("8010605010"),
    "LZWDecode",
    { maxDecompressedSize: 3 },
  );
  expect(result).toEqual({ ok: true, value: new TextEncoder().encode("AAA") });
});
