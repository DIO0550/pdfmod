import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../__tests__/fixtures/index";
import { Uint8ArrayEx } from "../index";

test("matchesAt: 指定位置で一致する場合に true を返す", () => {
  const thirdByte = 3;
  const startOffset = 4;
  const lastByte = 5;

  const data = readHexFixture("0102030405");
  expect(Uint8ArrayEx.matchesAt(data, 1, [2, thirdByte])).toBe(true);
  expect(Uint8ArrayEx.matchesAt(data, 1, readHexFixture("0203"))).toBe(true);
  expect(Uint8ArrayEx.matchesAt(data, 0, [1])).toBe(true);
  expect(Uint8ArrayEx.matchesAt(data, startOffset, [lastByte])).toBe(true);
});

test("matchesAt: 不一致または範囲外の場合に false を返す", () => {
  const fourthByte = 4;
  const startOffset = 4;
  const lastByte = 5;
  const pastEndByte = 6;
  const startOffset2 = 5;

  const data = readHexFixture("0102030405");
  expect(Uint8ArrayEx.matchesAt(data, 1, [2, fourthByte])).toBe(false);
  expect(
    Uint8ArrayEx.matchesAt(data, startOffset, [lastByte, pastEndByte]),
  ).toBe(false);
  expect(Uint8ArrayEx.matchesAt(data, startOffset2, [1])).toBe(false);
  expect(Uint8ArrayEx.matchesAt(data, -1, [1])).toBe(false);
});

test("indexOf: 先頭または途中で見つかる場合に some(index) を返す", () => {
  const percent = 0x25;
  const signatureP = 0x50;
  const signatureD = 0x44;
  const signatureF = 0x46;
  const signatureHyphen = 0x2d;
  const space = 0x20;

  const data = new TextEncoder().encode("  %PDF-");
  const pattern = [
    percent,
    signatureP,
    signatureD,
    signatureF,
    signatureHyphen,
  ];
  const result = Uint8ArrayEx.indexOf(data, pattern);
  assert(result.some);
  expect(result.value).toBe(2);

  const headResult = Uint8ArrayEx.indexOf(data, [space]);
  assert(headResult.some);
  expect(headResult.value).toBe(0);
});

test("indexOf: toIndex の範囲外にある場合は none を返す", () => {
  const percent = 0x25;
  const signatureP = 0x50;
  const signatureD = 0x44;
  const signatureF = 0x46;
  const signatureHyphen = 0x2d;
  const endOffset = 7;

  const data = new TextEncoder().encode("  %PDF-");
  const pattern = [
    percent,
    signatureP,
    signatureD,
    signatureF,
    signatureHyphen,
  ];
  // インデックス 2 から始まるが、toIndex = 2 の場合は範囲外
  expect(Uint8ArrayEx.indexOf(data, pattern, 0, 2).some).toBe(false);
  // toIndex = 7 であれば範囲内
  const inRange = Uint8ArrayEx.indexOf(data, pattern, 0, endOffset);
  assert(inRange.some);
  expect(inRange.value).toBe(2);
});

test("indexOf: パターンが見つからない、または空データの場合に none を返す", () => {
  const fourthByte = 4;
  const lastByte = 5;

  const data = readHexFixture("010203");
  expect(Uint8ArrayEx.indexOf(data, [fourthByte, lastByte]).some).toBe(false);

  const empty = new Uint8Array([]);
  expect(Uint8ArrayEx.indexOf(empty, [1]).some).toBe(false);
});
