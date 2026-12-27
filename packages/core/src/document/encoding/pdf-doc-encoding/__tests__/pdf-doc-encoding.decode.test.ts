import { expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import type { PdfWarning } from "../../../../pdf/errors/warning/index";
import {
  decodePdfDocEncoding,
  PDF_DOC_ENCODING,
  REPLACEMENT_CHAR,
} from "../../pdf-doc-encoding";

const lastPrintable = 0x7e;
const firstPrintable = 0x20;
const lastLatin1 = 0xff;
const firstLatin1 = 0xa1;
const softHyphen = 0xad;

test("ASCII バイト列をそのままデコードする", () => {
  const warnings: PdfWarning[] = [];
  const bytes = new TextEncoder().encode("Hello");
  const result = decodePdfDocEncoding(bytes, "Title", warnings);
  expect(result).toBe("Hello");
  expect(warnings).toHaveLength(0);
});

const PASSTHROUGH_BYTES: ReadonlyArray<readonly [number, string]> = [
  ...Array.from(
    { length: 0x18 },
    (_, i) => [i, String.fromCharCode(i)] as const,
  ),
  ...Array.from(
    { length: lastPrintable - firstPrintable + 1 },
    (_, i) =>
      [firstPrintable + i, String.fromCharCode(firstPrintable + i)] as const,
  ),
];

// ISO 32000-1 Annex D.2 のバイト順。
const SPECIAL_BYTES: ReadonlyArray<readonly [number, string]> = [
  { byte: 0x18, character: "˘" },
  { byte: 0x19, character: "ˇ" },
  { byte: 0x1a, character: "ˆ" },
  { byte: 0x1b, character: "˙" },
  { byte: 0x1c, character: "˝" },
  { byte: 0x1d, character: "˛" },
  { byte: 0x1e, character: "˚" },
  { byte: 0x1f, character: "˜" },
  { byte: 0x80, character: "•" },
  { byte: 0x81, character: "†" },
  { byte: 0x82, character: "‡" },
  { byte: 0x83, character: "…" },
  { byte: 0x84, character: "—" },
  { byte: 0x85, character: "–" },
  { byte: 0x86, character: "ƒ" },
  { byte: 0x87, character: "⁄" },
  { byte: 0x88, character: "‹" },
  { byte: 0x89, character: "›" },
  { byte: 0x8a, character: "−" },
  { byte: 0x8b, character: "‰" },
  { byte: 0x8c, character: "„" },
  { byte: 0x8d, character: "“" },
  { byte: 0x8e, character: "”" },
  { byte: 0x8f, character: "‘" },
  { byte: 0x90, character: "’" },
  { byte: 0x91, character: "‚" },
  { byte: 0x92, character: "™" },
  { byte: 0x93, character: "ﬁ" },
  { byte: 0x94, character: "ﬂ" },
  { byte: 0x95, character: "Ł" },
  { byte: 0x96, character: "Œ" },
  { byte: 0x97, character: "Š" },
  { byte: 0x98, character: "Ÿ" },
  { byte: 0x99, character: "Ž" },
  { byte: 0x9a, character: "ı" },
  { byte: 0x9b, character: "ł" },
  { byte: 0x9c, character: "œ" },
  { byte: 0x9d, character: "š" },
  { byte: 0x9e, character: "ž" },
  { byte: 0xa0, character: "€" },
].map(({ byte, character }) => [byte, character] as const);

const LATIN1_BYTES: ReadonlyArray<readonly [number, string]> = Array.from(
  { length: lastLatin1 - firstLatin1 + 1 },
  (_, i) => [firstLatin1 + i, String.fromCharCode(firstLatin1 + i)] as const,
).filter(([byte]) => byte !== softHyphen);

const ASSIGNED_BYTES: ReadonlyArray<readonly [number, string]> = [
  ...PASSTHROUGH_BYTES,
  ...SPECIAL_BYTES,
  ...LATIN1_BYTES,
];

test.each(
  ASSIGNED_BYTES,
)("PDFDocEncoding バイト 0x%i は対応する Unicode 文字にデコードされる", (byte, expected) => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(
    new Uint8Array([byte]),
    "Title",
    warnings,
  );
  expect(result).toBe(expected);
  expect(warnings).toHaveLength(0);
});

test("未割当バイト 0x7F は U+FFFD に置換される", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(readHexFixture("7f"), "Title", warnings);
  expect(result).toBe(REPLACEMENT_CHAR);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("PDF_DOC_ENCODING テーブルの 0x7F は undefined であり 0x7E は '~' である", () => {
  const deleteByte = 0x7f;
  const tilde = 0x7e;

  expect(PDF_DOC_ENCODING[deleteByte]).toBeUndefined();
  expect(PDF_DOC_ENCODING[tilde]).toBe("~");
});

test("未割当バイト 0x9F は U+FFFD に置換される", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(readHexFixture("9f"), "Title", warnings);
  expect(result).toBe(REPLACEMENT_CHAR);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("未割当バイト 0xAD は U+FFFD に置換される", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(readHexFixture("ad"), "Title", warnings);
  expect(result).toBe(REPLACEMENT_CHAR);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("未割当バイトが複数あっても警告は 1 件に集約される", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(
    readHexFixture("9f41ad42"),
    "Subject",
    warnings,
  );
  expect(result).toBe(`${REPLACEMENT_CHAR}A${REPLACEMENT_CHAR}B`);
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe("STRING_DECODE_FAILED");
});

test("未割当が混じっていても戻り値は string", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(readHexFixture("9f"), "Title", warnings);
  expect(typeof result).toBe("string");
});

test("警告メッセージに fieldName が含まれる", () => {
  const warnings: PdfWarning[] = [];
  decodePdfDocEncoding(readHexFixture("9f"), "Author", warnings);
  expect(warnings[0].message).toContain("Author");
});

test("空バイト列は空文字列を返し警告を出さない", () => {
  const warnings: PdfWarning[] = [];
  const result = decodePdfDocEncoding(new Uint8Array([]), "Title", warnings);
  expect(result).toBe("");
  expect(warnings).toHaveLength(0);
});
