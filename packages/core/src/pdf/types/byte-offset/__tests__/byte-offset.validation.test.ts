import { expect, test } from "vitest";
import { ByteOffset } from "../index";

const negativeInteger = -100;
const fractionAboveOne = 1.5;
const fractionBelowOne = 0.1;

test("ByteOffset.create returns Ok for 0", () => {
  const result = ByteOffset.create(0);
  expect(result).toStrictEqual({ ok: true, value: 0 });
});

test("ByteOffset.create returns Ok for positive integer", () => {
  const byteOffset = 1024;

  const result = ByteOffset.create(byteOffset);
  expect(result).toStrictEqual({ ok: true, value: 1024 });
});

test.each([
  -1,
  negativeInteger,
])("ByteOffset.create returns Err for negative number %d", (n) => {
  const result = ByteOffset.create(n);
  expect(result.ok).toBe(false);
});

test.each([
  fractionAboveOne,
  fractionBelowOne,
])("ByteOffset.create returns Err for non-integer %d", (n) => {
  const result = ByteOffset.create(n);
  expect(result.ok).toBe(false);
});

test("ByteOffset.of returns branded value", () => {
  const byteOffset = 1024;
  const expectedValue = 1024;

  const value: ByteOffset = ByteOffset.of(byteOffset);
  expect(value).toBe(expectedValue);
});

test("ByteOffset.add returns sum of two ByteOffsets", () => {
  const byteOffset = 100;
  const byteOffset2 = 50;
  const expectedAdd = 150;

  const a = ByteOffset.of(byteOffset);
  const b = ByteOffset.of(byteOffset2);
  expect(ByteOffset.add(a, b)).toBe(expectedAdd);
});

test("ByteOffset.add with zero", () => {
  const byteOffset = 200;
  const expectedAdd = 200;

  const a = ByteOffset.of(byteOffset);
  const b = ByteOffset.of(0);
  expect(ByteOffset.add(a, b)).toBe(expectedAdd);
});
