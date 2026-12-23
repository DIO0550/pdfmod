import { expect, test } from "vitest";
import { matrixElements } from "../../../../__tests__/geometry/index";
import { Matrix } from "../../matrix";

test("identityは単位行列[1,0,0,1,0,0]を返す", () => {
  expect(Matrix.identity()).toEqual([1, 0, 0, 1, 0, 0]);
});

test("createは指定された6要素を保持する", () => {
  expect(
    Matrix.create(...matrixElements({ a: 2, d: 3, tx: 10, ty: 20 })),
  ).toEqual(matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }));
});

test.each([
  matrixElements({ b: 2, c: 3, d: 4, tx: 5, ty: 6 }),
  matrixElements({ a: -1, b: 0.5, tx: 100, ty: -50 }),
  [0, 0, 0, 0, 0, 0],
])("create(%d,%d,%d,%d,%d,%d)は値を維持する", (a, b, c, d, e, f) => {
  expect(Matrix.create(a, b, c, d, e, f)).toEqual([a, b, c, d, e, f]);
});

test("identityは呼び出し毎に新しい tuple を返す (singleton ではない)", () => {
  expect(Matrix.identity()).not.toBe(Matrix.identity());
});
