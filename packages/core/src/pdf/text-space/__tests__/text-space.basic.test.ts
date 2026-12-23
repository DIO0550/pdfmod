import { expect, test } from "vitest";
import { TextSpace } from "../index";

// 1000 グリッド単位は 1 em。
test("toEm は 1000 を 1 に変換する", () => {
  const textUnits = 1000;

  expect(TextSpace.toEm(textUnits)).toBe(1);
});

// AFM 由来の典型例: 文字 'H' のグリフ幅 722 グリッド単位は 0.722 em。
test("toEm は 722 (1 文字の幅例) を 0.722 に変換する", () => {
  const textUnits = 722;
  const expectedToEm = 0.722;

  expect(TextSpace.toEm(textUnits)).toBeCloseTo(expectedToEm);
});

// TJ 配列の位置調整値 40 は 0.04 em のバックシフト。
test("toEm は TJ 配列値 40 を 0.04 に変換する", () => {
  const textUnits = 40;
  const expectedToEm = 0.04;

  expect(TextSpace.toEm(textUnits)).toBeCloseTo(expectedToEm);
});

// TJ 配列の数値要素は integer / real のいずれも取り得るため、小数入力も受理する。
test("toEm は小数（real 値）入力も受理する", () => {
  const textUnits = 40.5;
  const expectedToEm = 0.0405;
  const textUnits2 = -0.5;
  const expectedToEm2 = -0.0005;

  expect(TextSpace.toEm(textUnits)).toBeCloseTo(expectedToEm);
  expect(TextSpace.toEm(textUnits2)).toBeCloseTo(expectedToEm2);
});

// 0 の境界。
test("toEm は 0 を 0 に変換する", () => {
  expect(TextSpace.toEm(0)).toBe(0);
});

// 負数の符号保持。
test("toEm は負数で符号を保つ", () => {
  const textUnits = -1000;
  const textUnits2 = -50;
  const expectedToEm = -0.05;

  expect(TextSpace.toEm(textUnits)).toBe(-1);
  expect(TextSpace.toEm(textUnits2)).toBeCloseTo(expectedToEm);
});
