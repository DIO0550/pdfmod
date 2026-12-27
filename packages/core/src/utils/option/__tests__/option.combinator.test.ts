import { expect, test, vi } from "vitest";
import { flatMap, map, none, some, unwrapOr } from "../index";

test("mapはSomeに対して関数を適用し新しいSomeを返す", () => {
  const factor = 3;

  const result = map(some(2), (x) => x * factor);
  expect(result).toEqual({ some: true, value: 6 });
});

test("mapはNoneに対してNoneをそのまま返す", () => {
  const factor = 3;

  const result = map(none, (x: number) => x * factor);
  expect(result).toBe(none);
});

test("mapはfnがnullを返す場合Noneを返す", () => {
  const result = map(some(2), () => null);
  expect(result).toBe(none);
});

test("flatMapはSomeに対してfnがSomeを返す場合Someを返す", () => {
  const factor = 3;

  const result = flatMap(some(2), (x) => some(x * factor));
  expect(result).toEqual({ some: true, value: 6 });
});

test("flatMapはSomeに対してfnがNoneを返す場合Noneを返す", () => {
  const result = flatMap(some(2), () => none);
  expect(result).toBe(none);
});

test("flatMapはNoneに対してNoneをそのまま返す", () => {
  const factor = 3;

  const result = flatMap(none, (x: number) => some(x * factor));
  expect(result).toBe(none);
});

test("unwrapOrはSomeからvalueを取得する", () => {
  const presentValue = 42;
  const expectedResult = 42;

  const result = unwrapOr(some(presentValue), 0);
  expect(result).toBe(expectedResult);
});

test("unwrapOrはNoneからdefaultValueを取得する", () => {
  const result = unwrapOr(none, 0);
  expect(result).toBe(0);
});

// --- エッジケース ---

test("mapはfnがundefinedを返す場合Noneを返す", () => {
  const result = map(some(1), () => undefined);
  expect(result).toBe(none);
});

test("mapはNoneに対してfnを呼ばない", () => {
  const fn = vi.fn();
  map(none, fn);
  expect(fn).not.toHaveBeenCalled();
});

test("flatMapはNoneに対してfnを呼ばない", () => {
  const fn = vi.fn();
  flatMap(none, fn);
  expect(fn).not.toHaveBeenCalled();
});

test("mapはfnが例外を投げた場合そのまま伝播する", () => {
  const error = new Error("test error");
  expect(() =>
    map(some(1), () => {
      throw error;
    }),
  ).toThrow(error);
});
