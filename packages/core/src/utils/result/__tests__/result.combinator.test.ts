import { expect, test, vi } from "vitest";
import type { Result } from "../index";
import { err, flatMap, map, ok, unwrapOr } from "../index";

// map

test("mapはok値を変換する", () => {
  const factor = 3;

  const result = map(ok(2), (v) => v * factor);
  expect(result).toEqual({ ok: true, value: 6 });
});

test("mapはerrをそのまま返す", () => {
  const factor = 3;

  const result = map(err("fail"), (v: number) => v * factor);
  expect(result).toEqual({ ok: false, error: "fail" });
});

// flatMap

test("flatMapはok結果をチェーンする", () => {
  const successValue = 5;

  const double = (n: number): Result<number, string> => ok(n * 2);
  expect(flatMap(ok(successValue), double)).toEqual({ ok: true, value: 10 });
});

test("flatMapはerrで短絡する", () => {
  const double = (n: number): Result<number, string> => ok(n * 2);
  expect(flatMap(err<string>("fail"), double)).toEqual({
    ok: false,
    error: "fail",
  });
});

test("flatMapは関数からのerrを伝播する", () => {
  const successValue = 5;

  expect(flatMap(ok(successValue), () => err("inner fail"))).toEqual({
    ok: false,
    error: "inner fail",
  });
});

// unwrapOr

test("unwrapOrはokから値を取り出す", () => {
  const successValue = 42;
  const expectedValue = 42;

  expect(unwrapOr(ok(successValue), 0)).toBe(expectedValue);
});

test("unwrapOrはerrに対してデフォルト値を返す", () => {
  expect(unwrapOr(err("fail"), 0)).toBe(0);
});

// --- コールバック非実行テスト ---

test("mapはerrに対してfnを呼ばない", () => {
  const fn = vi.fn();
  map(err("e"), fn);
  expect(fn).not.toHaveBeenCalled();
});

test("flatMapはerrに対してfnを呼ばない", () => {
  const fn = vi.fn();
  flatMap(err("e"), fn);
  expect(fn).not.toHaveBeenCalled();
});

test("mapはfnが例外を投げた場合そのまま伝播する", () => {
  const error = new Error("test error");
  expect(() =>
    map(ok(1), () => {
      throw error;
    }),
  ).toThrow(error);
});
