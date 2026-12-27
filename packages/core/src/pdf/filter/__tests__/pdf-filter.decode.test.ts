import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../__tests__/fixtures/index";
import { PdfFilter } from "../index";

// zlib.deflateSync(Buffer.from("Hello, PDF!")) -> 11 bytes decompressed
const VALID_ZLIB_DATA = readHexFixture(
  "789cf348cdc9c9d75108707153040015ab033c",
);

test("PdfFilter.decode returns original data when filter is undefined", async () => {
  const input = readHexFixture("01020304");
  const result = await PdfFilter.decode(input, undefined);
  assert(result.ok);
  expect(result.value).toBe(input);
});

test("PdfFilter.decode decodes FlateDecode compressed data", async () => {
  const result = await PdfFilter.decode(VALID_ZLIB_DATA, "FlateDecode");
  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe("Hello, PDF!");
});

test("PdfFilter.decode returns error for unsupported filter", async () => {
  const input = readHexFixture("010203");
  const result = await PdfFilter.decode(input, "DCTDecode");
  assert(!result.ok);
  expect(result.error.code).toBe("PDF_FILTER_UNSUPPORTED");
  expect(result.error.message).toContain("DCTDecode");
});

test("PdfFilter.decode passes maxDecompressedSize to decompressFlate and fails if exceeded", async () => {
  const result = await PdfFilter.decode(VALID_ZLIB_DATA, "FlateDecode", {
    maxDecompressedSize: 5,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("FLATEDECODE_FAILED");
  expect(result.error.message).toContain("exceeds limit");
});

test("PdfFilter.decode returns error for corrupted FlateDecode data", async () => {
  const truncated = readHexFixture("789c0bc9");
  const result = await PdfFilter.decode(truncated, "FlateDecode");
  assert(!result.ok);
  expect(result.error.code).toBe("FLATEDECODE_FAILED");
});
