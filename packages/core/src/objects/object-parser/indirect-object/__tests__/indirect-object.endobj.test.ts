import { assert, expect, test } from "vitest";
import { Tokenizer } from "../../../../lexer/tokenizer/index";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { BufferedTokenizer } from "../../buffered-tokenizer/index";
import { IndirectObject } from "../index";

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const btOf = (s: string): BufferedTokenizer =>
  new BufferedTokenizer(new Tokenizer(enc(s)));

test("validateEndobj: 正常", () => {
  const result = IndirectObject.validateEndobj(
    btOf("endobj"),
    ByteOffset.of(0),
  );
  expect(result.some).toBe(false);
});

test("validateEndobj: EOF で OBJECT_PARSE_UNTERMINATED", () => {
  const result = IndirectObject.validateEndobj(btOf(""), ByteOffset.of(0));
  assert(result.some);
  expect(result.value.code).toBe("OBJECT_PARSE_UNTERMINATED");
});

test("validateEndobj: 誤トークンで OBJECT_PARSE_UNEXPECTED_TOKEN", () => {
  const result = IndirectObject.validateEndobj(btOf("foo"), ByteOffset.of(0));
  assert(result.some);
  expect(result.value.code).toBe("OBJECT_PARSE_UNEXPECTED_TOKEN");
});

test("validateEndobjAt: 正常", () => {
  const data = enc("endobj");
  const result = IndirectObject.validateEndobjAt(data, ByteOffset.of(0));
  expect(result.some).toBe(false);
});

test("validateEndobjAt: EOF で OBJECT_PARSE_UNTERMINATED", () => {
  const data = enc("");
  const result = IndirectObject.validateEndobjAt(data, ByteOffset.of(0));
  assert(result.some);
  expect(result.value.code).toBe("OBJECT_PARSE_UNTERMINATED");
});

test("validateEndobjAt: 誤トークンで OBJECT_PARSE_UNEXPECTED_TOKEN", () => {
  const data = enc("foo");
  const result = IndirectObject.validateEndobjAt(data, ByteOffset.of(0));
  assert(result.some);
  expect(result.value.code).toBe("OBJECT_PARSE_UNEXPECTED_TOKEN");
});

test("validateEndobj: 非 0 baseOffset 時の誤トークン offset は baseOffset + token.offset", () => {
  const byteOffset = 10;
  const expectedOffset = 12;

  const result = IndirectObject.validateEndobj(
    btOf("  foo"),
    ByteOffset.of(byteOffset),
  );
  assert(result.some);
  expect(result.value.offset as number).toBe(expectedOffset);
});

test("validateEndobj: 非 0 baseOffset 時の EOF offset は baseOffset + token.offset", () => {
  const byteOffset = 10;
  const expectedOffset = 12;

  const result = IndirectObject.validateEndobj(
    btOf("  "),
    ByteOffset.of(byteOffset),
  );
  assert(result.some);
  expect(result.value.offset as number).toBe(expectedOffset);
});

test("validateEndobjAt: 非 0 absPos 時の誤トークン offset は absPos + token.offset（コメントスキップ込み）", () => {
  const byteLength = 20;
  const fillByte = 0x20;
  const byteOffset = 20;
  const expectedOffset = 25;

  const padding = new Uint8Array(byteLength);
  padding.fill(fillByte);
  const tail = enc("  %c\nfoo");
  const data = new Uint8Array(padding.length + tail.length);
  data.set(padding, 0);
  data.set(tail, padding.length);
  const result = IndirectObject.validateEndobjAt(
    data,
    ByteOffset.of(byteOffset),
  );
  assert(result.some);
  expect(result.value.offset as number).toBe(expectedOffset);
});

test("validateEndobjAt: 非 0 absPos 時の EOF offset は absPos + token.offset", () => {
  const byteLength = 22;
  const fillByte = 0x20;
  const byteOffset = 20;
  const expectedOffset = 22;

  const data = new Uint8Array(byteLength);
  data.fill(fillByte);
  const result = IndirectObject.validateEndobjAt(
    data,
    ByteOffset.of(byteOffset),
  );
  assert(result.some);
  expect(result.value.offset as number).toBe(expectedOffset);
});
