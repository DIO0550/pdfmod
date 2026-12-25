import { expect, test } from "vitest";
import { MathEx } from "../index";

// 百分率を比率に変換する基本ケース。
test("fromPercent は n / 100 を返す", () => {
  const percentage = 100;
  const percentage2 = 200;
  const percentage3 = 50;
  const expectedFromPercent = 0.5;

  expect(MathEx.fromPercent(percentage)).toBe(1);
  expect(MathEx.fromPercent(percentage2)).toBe(2);
  expect(MathEx.fromPercent(percentage3)).toBe(expectedFromPercent);
});

// 0 と負数の境界。
test("fromPercent は 0 で 0、負数で符号を保つ", () => {
  const percentage = -100;

  expect(MathEx.fromPercent(0)).toBe(0);
  expect(MathEx.fromPercent(percentage)).toBe(-1);
});
