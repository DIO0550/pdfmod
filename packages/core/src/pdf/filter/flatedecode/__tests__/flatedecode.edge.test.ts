import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { decompressFlate } from "../index";

test("切り詰められた圧縮データに対してエラーを返す", async () => {
  // zlib header + truncated data
  const truncated = readHexFixture("789cf348cd");
  const result = await decompressFlate(truncated);
  expect(result.ok).toBe(false);
  assert(!result.ok);
  expect(result.error.code).toBe("FLATEDECODE_FAILED");
});

test("ヘッダのみでデータ部分が欠損した入力に対してエラーを返す", async () => {
  // zlib header only (0x78 0x9C)
  const headerOnly = readHexFixture("789c");
  const result = await decompressFlate(headerOnly);
  expect(result.ok).toBe(false);
  assert(!result.ok);
  expect(result.error.code).toBe("FLATEDECODE_FAILED");
});
