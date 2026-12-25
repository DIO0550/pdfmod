import { expect, test } from "vitest";
import { GenerationNumber } from "../index";

const negativeInteger = -100;
const fractionAboveOne = 1.5;
const fractionBelowOne = 0.1;

test("GenerationNumber.create returns Ok for 0", () => {
  const result = GenerationNumber.create(0);
  expect(result).toStrictEqual({ ok: true, value: 0 });
});

test("GenerationNumber.create returns Ok for 65535", () => {
  const generationNumber = 65535;

  const result = GenerationNumber.create(generationNumber);
  expect(result).toStrictEqual({ ok: true, value: 65535 });
});

test.each([
  -1,
  negativeInteger,
])("GenerationNumber.create returns Err for negative number %d", (n) => {
  const result = GenerationNumber.create(n);
  expect(result.ok).toBe(false);
});

test("GenerationNumber.create returns Err for 65536", () => {
  const generationNumber = 65536;

  const result = GenerationNumber.create(generationNumber);
  expect(result.ok).toBe(false);
});

test.each([
  fractionAboveOne,
  fractionBelowOne,
])("GenerationNumber.create returns Err for non-integer %d", (n) => {
  const result = GenerationNumber.create(n);
  expect(result.ok).toBe(false);
});

test("GenerationNumber.of returns branded value", () => {
  const value: GenerationNumber = GenerationNumber.of(0);
  expect(value).toBe(0);
});
