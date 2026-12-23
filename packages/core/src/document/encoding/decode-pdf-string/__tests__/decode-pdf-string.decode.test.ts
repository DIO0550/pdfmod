import { expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import type { PdfWarning } from "../../../../pdf/errors/warning/index";
import type { PdfString } from "../../../../pdf/types/pdf-types/index";
import { none, some } from "../../../../utils/option";
import { decodePdfString } from "../../decode-pdf-string";
import { REPLACEMENT_CHAR } from "../../pdf-doc-encoding";

const pdfString = (bytes: Uint8Array): PdfString => ({
  type: "string",
  value: bytes,
  encoding: "literal",
});

test("空バイト列は空文字列を返し警告を出さない", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfString(
    pdfString(new Uint8Array([])),
    "Title",
    warnings,
  );
  expect(result).toEqual(some(""));
  expect(warnings).toHaveLength(0);
});

test("UTF-8 BOM 単独は空文字列を返し警告を出さない", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbbbf");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some(""));
  expect(warnings).toHaveLength(0);
});

test("UTF-8 BOM 付きの日本語と補助平面文字を復号する", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbbbfe697a5f09f9a80");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("日🚀"));
  expect(warnings).toHaveLength(0);
});

test("UTF-8 BOM の直後の U+FEFF は本文に残る", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbbbfefbbbf41");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("\uFEFFA"));
  expect(warnings).toHaveLength(0);
});

test("UTF-8 BOM の後が不正な符号化なら値を採用しない", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbbbfc328");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(none);
  expect(warnings).toEqual([
    { code: "STRING_DECODE_FAILED", message: "UTF-8 decode failed for /Title" },
  ]);
});

test("UTF-8 BOM の後でマルチバイト列が途切れた場合は警告する", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbbbfe381");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(none);
  expect(warnings).toEqual([
    { code: "STRING_DECODE_FAILED", message: "UTF-8 decode failed for /Title" },
  ]);
});

test("不完全な UTF-8 BOM 接頭辞は PDFDocEncoding で復号する", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("efbb");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("ï»"));
  expect(warnings).toHaveLength(0);
});

test("長い UTF-8 BOM 付き文字列を最後まで復号する", () => {
  const bomLength = 3;
  const repeatCount = 4096;
  const bomFirst = 0xef;
  const bomSecond = 0xbb;
  const bomThird = 0xbf;

  const warnings: PdfWarning[] = [];
  const encodedDay = readHexFixture("e697a5");
  const bytes = new Uint8Array(bomLength + encodedDay.length * repeatCount);
  bytes.set([bomFirst, bomSecond, bomThird]);
  for (let index = 0; index < repeatCount; index++) {
    const bomLength = 3;

    bytes.set(encodedDay, bomLength + index * encodedDay.length);
  }
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("日".repeat(repeatCount)));
  expect(warnings).toHaveLength(0);
});

test("BOM 単独 (0xFE 0xFF のみ) は空文字列を返し警告を出さない", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfString(
    pdfString(readHexFixture("feff")),
    "Title",
    warnings,
  );
  expect(result).toEqual(some(""));
  expect(warnings).toHaveLength(0);
});

test("BOM + UTF-16BE バイト列が日本語文字列にデコードされる", () => {
  const warnings: PdfWarning[] = [];
  // "日本" = U+65E5 U+672C → BE bytes: 65 E5 67 2C
  const bytes = readHexFixture("feff65e5672c");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("日本"));
  expect(warnings).toHaveLength(0);
});

test("BOM + UTF-16BE のサロゲートペア（🚀 = U+1F680）が正しくデコードされる", () => {
  const warnings: PdfWarning[] = [];
  // 🚀 = U+1F680 → UTF-16: D83D DE80 → BE bytes: D8 3D DE 80
  const bytes = readHexFixture("feffd83dde80");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("🚀"));
  expect(warnings).toHaveLength(0);
});

test("BOM + 奇数長バイト列は none + STRING_DECODE_FAILED", () => {
  const warnings: PdfWarning[] = [];
  // 0xFE 0xFF + [0x00, 0x41, 0x00] (3 バイト = 奇数)
  const bytes = readHexFixture("feff004100");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(none);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
  expect(warnings[0].message).toContain("Title");
});

test("BOM + 単独 high surrogate (D8 3D + 通常文字) は none + STRING_DECODE_FAILED", () => {
  const warnings: PdfWarning[] = [];
  // 0xFE 0xFF + 0xD8 0x3D 0x00 0x41 (high surrogate の後に通常の A が続く = 不正)
  const bytes = readHexFixture("feffd83d0041");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(none);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("BOM + 単独 low surrogate (DE 80 単独) は none + STRING_DECODE_FAILED", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("feffde80");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(none);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("BOM なしバイト列 (ASCII) は decodePdfDocEncoding に委譲される", () => {
  const warnings: PdfWarning[] = [];
  // ASCII "Hello"
  const bytes = new TextEncoder().encode("Hello");
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some("Hello"));
  expect(warnings).toHaveLength(0);
});

test("BOM なし + PDFDocEncoding 未割当バイトは U+FFFD 置換 + 警告 1 件", () => {
  const warnings: PdfWarning[] = [];
  const bytes = readHexFixture("9f41"); // 0x9F 未割当 + "A"
  const result = decodePdfString(pdfString(bytes), "Title", warnings);
  expect(result).toEqual(some(`${REPLACEMENT_CHAR}A`));
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});
