import { expect, test } from "vitest";
import { none, some } from "../../option/index";
import { err, ok } from "../../result/index";
import { toOption, toResult } from "../index";

test("toOptionはOkをSomeに変換する", () => {
  const successValue = 42;

  const result = toOption(ok(successValue));
  expect(result).toEqual({ some: true, value: 42 });
});

test("toOptionはErrをNoneに変換する", () => {
  const result = toOption(err("error"));
  expect(result).toBe(none);
});

test.each([[0], [false], [""]])("toOption(ok(%s)) はSomeを返す", (value) => {
  const result = toOption(ok(value));
  expect(result).toEqual({ some: true, value });
});

test("toResultはSomeをOkに変換する", () => {
  const presentValue = 42;

  const result = toResult(some(presentValue), "missing");
  expect(result).toEqual({ ok: true, value: 42 });
});

test("toResultはNoneを指定エラーのErrに変換する", () => {
  const result = toResult(none, "missing");
  expect(result).toEqual({ ok: false, error: "missing" });
});

test.each([
  [0],
  [false],
  [""],
])("toResult(some(%s), error) はOkを返す", (value) => {
  const result = toResult(some(value), "missing");
  expect(result).toEqual({ ok: true, value });
});

test("toResultとtoOptionの往復で値が保存される", () => {
  const presentValue = 42;

  const roundTripped = toOption(toResult(some(presentValue), "e"));
  expect(roundTripped).toEqual({ some: true, value: 42 });
});

test("toOptionとtoResultの往復で値が保存される", () => {
  const successValue = 42;

  const roundTripped = toResult(toOption(ok(successValue)), "e");
  expect(roundTripped).toEqual({ ok: true, value: 42 });
});

test("noneはtoResultとtoOptionの往復でnoneに戻る", () => {
  const roundTripped = toOption(toResult<number, string>(none, "e"));
  expect(roundTripped).toBe(none);
});
