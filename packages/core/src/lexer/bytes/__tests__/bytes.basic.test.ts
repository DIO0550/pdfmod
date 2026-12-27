import { expect, test } from "vitest";
import { none, some } from "../../../utils/option/index";
import {
  isPdfDelimiter,
  isPdfDigit,
  isPdfLineBreak,
  isPdfTokenBoundary,
  isPdfWhitespace,
  PdfEol,
  skipWhitespaceAndComments,
} from "../index";

const tab = 0x09;
const lineFeed = 0x0a;
const formFeed = 0x0c;
const carriageReturn = 0x0d;
const space = 0x20;
const backspace = 0x08;
const verticalTab = 0x0b;
const shiftOut = 0x0e;
const unitSeparator = 0x1f;
const exclamation = 0x21;
const openParen = 0x28;
const closeParen = 0x29;
const lessThan = 0x3c;
const greaterThan = 0x3e;
const openBracket = 0x5b;
const closeBracket = 0x5d;
const openBrace = 0x7b;
const closeBrace = 0x7d;
const slash = 0x2f;
const percent = 0x25;
const capitalA = 0x41;
const digitZero = 0x30;
const digitFive = 0x35;
const digitNine = 0x39;
const colon = 0x3a;

function encode(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

test("LF終端のコメントをスキップする", () => {
  const expectedOffset = 9;

  const data = encode("%comment\nA");
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("CR終端のコメントをスキップする", () => {
  const expectedOffset = 9;

  const data = encode("%comment\rA");
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("CRLF終端のコメントをスキップする", () => {
  const expectedOffset = 10;

  const data = encode("%comment\r\nA");
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("end引数でスキップ範囲を制限する", () => {
  const data = encode("  ABC");
  expect(skipWhitespaceAndComments(data, 0, 1)).toBe(1);
});

// --- isPdfWhitespace edge cases ---

test.each([
  [0x00, true],
  [tab, true],
  [lineFeed, true],
  [formFeed, true],
  [carriageReturn, true],
  [space, true],
])("isPdfWhitespace(0x%s) は %s を返す", (byte, expected) => {
  expect(isPdfWhitespace(byte)).toBe(expected);
});

test.each([
  [0x01],
  [backspace],
  [verticalTab],
  [shiftOut],
  [unitSeparator],
  [exclamation],
])("isPdfWhitespace(0x%s) は false を返す", (byte) => {
  expect(isPdfWhitespace(byte)).toBe(false);
});

// --- isPdfDelimiter edge cases ---

test.each([
  [openParen],
  [closeParen],
  [lessThan],
  [greaterThan],
  [openBracket],
  [closeBracket],
  [openBrace],
  [closeBrace],
  [slash],
  [percent],
])("isPdfDelimiter(0x%s) は true を返す", (byte) => {
  expect(isPdfDelimiter(byte)).toBe(true);
});

test.each([
  [capitalA],
  [digitZero],
  [space],
  [0x00],
])("isPdfDelimiter(0x%s) は false を返す", (byte) => {
  expect(isPdfDelimiter(byte)).toBe(false);
});

// --- isPdfTokenBoundary edge cases ---

test("isPdfTokenBoundary はホワイトスペースに true を返す", () => {
  const input = 0x20;

  expect(isPdfTokenBoundary(input)).toBe(true);
});

test("isPdfTokenBoundary はデリミタに true を返す", () => {
  const input = 0x28;

  expect(isPdfTokenBoundary(input)).toBe(true);
});

test("isPdfTokenBoundary は通常文字に false を返す", () => {
  const input = 0x41;

  expect(isPdfTokenBoundary(input)).toBe(false);
});

test.each([
  [lineFeed],
  [carriageReturn],
])("isPdfLineBreak(0x%s) は true を返す", (byte) => {
  expect(isPdfLineBreak(byte)).toBe(true);
});

test.each([
  [space],
  [tab],
  [0x00],
  [formFeed],
  [capitalA],
])("isPdfLineBreak(0x%s) は false を返す", (byte) => {
  expect(isPdfLineBreak(byte)).toBe(false);
});

test.each([
  [digitZero],
  [digitFive],
  [digitNine],
])("isPdfDigit(0x%s) は true を返す", (byte) => {
  expect(isPdfDigit(byte)).toBe(true);
});

test.each([
  [slash],
  [colon],
  [capitalA],
  [space],
])("isPdfDigit(0x%s) は false を返す", (byte) => {
  expect(isPdfDigit(byte)).toBe(false);
});

// --- skipWhitespaceAndComments edge cases ---

test("改行なしEOFコメントをスキップする", () => {
  const expectedOffset = 8;

  const data = encode("%comment");
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("連続コメントをスキップする", () => {
  const expectedOffset = 15;

  const data = encode("%first\n%second\nA");
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("pos === end のケースで即座に返す", () => {
  const startOffset = 3;
  const endOffset = 3;
  const expectedOffset = 3;

  const data = encode("ABC");
  expect(skipWhitespaceAndComments(data, startOffset, endOffset)).toBe(
    expectedOffset,
  );
});

test("endがコメント途中のケースで途中まで進む", () => {
  const endOffset = 5;
  const expectedOffset = 5;

  const data = encode("%comment\nA");
  expect(skipWhitespaceAndComments(data, 0, endOffset)).toBe(expectedOffset);
});

test("開始位置が非空白のケースで即座に返す", () => {
  const data = encode("ABC");
  expect(skipWhitespaceAndComments(data, 0)).toBe(0);
});

// --- PdfEol ---

test("PdfEol.matchAt は LF (0x0A) を検出して some('lf') を返す", () => {
  const data = encode("\n");
  expect(PdfEol.matchAt(data, 0)).toEqual(some("lf"));
});

test("PdfEol.matchAt は CR (0x0D) の直後が非 LF のとき some('cr') を返す", () => {
  const data = encode("\rA");
  expect(PdfEol.matchAt(data, 0)).toEqual(some("cr"));
});

test("PdfEol.matchAt は CRLF (0x0D, 0x0A) を検出して some('crlf') を返す", () => {
  const data = encode("\r\n");
  expect(PdfEol.matchAt(data, 0)).toEqual(some("crlf"));
});

test("PdfEol.matchAt は配列末尾の CR (pos === length - 1) で some('cr') を返す", () => {
  const data = encode("\r");
  expect(PdfEol.matchAt(data, 0)).toEqual(some("cr"));
});

test("PdfEol.matchAt は非 EOL バイトで none を返す", () => {
  const data = encode(" A");
  expect(PdfEol.matchAt(data, 0)).toEqual(none);
});

test("PdfEol.matchAt は範囲外 (pos >= length) で none を返す", () => {
  const startOffset = 5;

  const data = encode("A");
  expect(PdfEol.matchAt(data, 1)).toEqual(none);
  expect(PdfEol.matchAt(data, startOffset)).toEqual(none);
});

test("PdfEol.byteLengthOf は crlf で 2、lf と cr で 1 を返す", () => {
  expect(PdfEol.byteLengthOf("crlf")).toBe(2);
  expect(PdfEol.byteLengthOf("lf")).toBe(1);
  expect(PdfEol.byteLengthOf("cr")).toBe(1);
});
