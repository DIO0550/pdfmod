import { expect, test } from "vitest";
import { matrixElements } from "../../../../__tests__/geometry/index";
import { Matrix } from "../../matrix";

test("identity × M は M を返す（左中立）", () => {
  const m = Matrix.create(...matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }));
  expect(Matrix.multiply(Matrix.identity(), m)).toEqual(
    matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }),
  );
});

test("M × identity は M を返す（右中立）", () => {
  const m = Matrix.create(...matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }));
  expect(Matrix.multiply(m, Matrix.identity())).toEqual(
    matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }),
  );
});

test("平行移動の合成: T(10,20) × T(5,7) = T(15,27)", () => {
  const t1 = Matrix.create(...matrixElements({ tx: 10, ty: 20 }));
  const t2 = Matrix.create(...matrixElements({ tx: 5, ty: 7 }));
  expect(Matrix.multiply(t1, t2)).toEqual(matrixElements({ tx: 15, ty: 27 }));
});

test("拡大の合成: S(2,3) × S(4,5) = S(8,15)", () => {
  const s1 = Matrix.create(...matrixElements({ a: 2, d: 3 }));
  const s2 = Matrix.create(...matrixElements({ a: 4, d: 5 }));
  expect(Matrix.multiply(s1, s2)).toEqual(matrixElements({ a: 8, d: 15 }));
});

test("90度回転 × 90度回転 = 180度回転 [-1, 0, -0, -1, 0, 0]", () => {
  const r90 = Matrix.create(0, 1, -1, 0, 0, 0);
  expect(Matrix.multiply(r90, r90)).toEqual([-1, 0, -0, -1, 0, 0]);
});

test("multiply は非可換 (left × right ≠ right × left)", () => {
  const t = Matrix.create(...matrixElements({ tx: 10 }));
  const s = Matrix.create(2, 0, 0, 2, 0, 0);
  expect(Matrix.multiply(t, s)).not.toEqual(Matrix.multiply(s, t));
});

test("元の left / right は mutate されない（値が保たれる）", () => {
  const left = Matrix.create(
    ...matrixElements({ b: 2, c: 3, d: 4, tx: 5, ty: 6 }),
  );
  const right = Matrix.create(
    ...matrixElements({ a: 7, b: 8, c: 9, d: 10, tx: 11, ty: 12 }),
  );
  Matrix.multiply(left, right);
  expect(left).toEqual(matrixElements({ b: 2, c: 3, d: 4, tx: 5, ty: 6 }));
  expect(right).toEqual(
    matrixElements({ a: 7, b: 8, c: 9, d: 10, tx: 11, ty: 12 }),
  );
});
