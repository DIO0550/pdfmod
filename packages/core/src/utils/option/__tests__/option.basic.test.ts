import { expect, test } from "vitest";
import type { Option } from "../index";
import { fromNullable, none, some, unwrapOr } from "../index";

test("someは{ some: true, value }を生成する", () => {
  const presentValue = 42;

  const result = some(presentValue);
  expect(result).toEqual({ some: true, value: 42 });
});

test("someはObject.freeze済みである", () => {
  const presentValue = 42;

  const result = some(presentValue);
  expect(Object.isFrozen(result)).toBe(true);
});

test("noneは{ some: false }である", () => {
  expect(none).toEqual({ some: false });
});

test("noneはObject.freeze済みである", () => {
  expect(Object.isFrozen(none)).toBe(true);
});

test("noneはシングルトンである", () => {
  const a = none;
  const b = none;
  expect(a).toBe(b);
});

test("fromNullableは有効値に対してSomeを返す", () => {
  const presentValue = 42;

  const result = fromNullable(presentValue);
  expect(result).toEqual({ some: true, value: 42 });
});

test("fromNullableはnullに対してNoneを返す", () => {
  const result = fromNullable(null);
  expect(result).toBe(none);
});

test("fromNullableはundefinedに対してNoneを返す", () => {
  const result = fromNullable(undefined);
  expect(result).toBe(none);
});

test("discriminantによる型絞り込みができる", () => {
  const presentValue = 42;
  const expectedValue = 42;

  const opt: Option<number> = some(presentValue);
  expect(opt.some).toBe(true);
  expect((opt as { some: true; value: number }).value).toBe(expectedValue);
});

// --- falsy値テスト ---

test.each([[0], [false], [""]])("fromNullable(%s) はSomeを返す", (value) => {
  const result = fromNullable(value);
  expect(result).toEqual({ some: true, value });
});

test("unwrapOr(some(0), 1) は 0 を返す", () => {
  expect(unwrapOr(some(0), 1)).toBe(0);
});
