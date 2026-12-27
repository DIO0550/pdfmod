import { expect, test } from "vitest";
import { matrixElements } from "../../../../__tests__/geometry/index";
import { TextObject } from "../../text-object";

// active=true の任意 TextObject を生で組むヘルパ（dirty state 構築用）
const buildActive = (
  textMatrix: readonly [number, number, number, number, number, number],
  textLineMatrix: readonly [number, number, number, number, number, number],
): TextObject =>
  ({
    active: true,
    textMatrix,
    textLineMatrix,
  }) as TextObject;

// active=false の任意 TextObject を生で組むヘルパ（inactive dirty state 構築用）
const buildInactive = (
  textMatrix: readonly [number, number, number, number, number, number],
  textLineMatrix: readonly [number, number, number, number, number, number],
): TextObject =>
  ({
    active: false,
    textMatrix,
    textLineMatrix,
  }) as TextObject;

// 1. 水平移動: textMatrix が動き textLineMatrix は不変
test("translateText(state, 10, 0) は textMatrix を水平移動し textLineMatrix を変更しない", () => {
  const translation = { tx: 10, ty: 0 } as const;

  const state = buildActive(
    matrixElements({ tx: 72, ty: 720 }),
    matrixElements({ tx: 72, ty: 720 }),
  );
  const next = TextObject.translateText(state, translation.tx, translation.ty);
  expect(next.textMatrix).toEqual(matrixElements({ tx: 82, ty: 720 }));
  expect(next.textLineMatrix).toEqual(matrixElements({ tx: 72, ty: 720 }));
});

// 2. 非可換性 / 一般化: translate(5,-3) × Tm (scale を含む Tm で向きを固定)
// 平行移動同士だと左右を入れ替えても同結果になり向き誤りを検出できない。
// scale を含む Tm を使い multiply(translation, Tm) の向きを固定する。
// translate(5,-3) × [2,0,0,2,10,20] = [2,0,0,2,20,14]（逆順なら [2,0,0,2,15,17]）
test("translateText(state, 5, -3) は textMatrix を translate(5,-3) × Tm にする", () => {
  const translation = { tx: 5, ty: -3 } as const;

  const state = buildActive(
    matrixElements({ a: 2, d: 2, tx: 10, ty: 20 }),
    matrixElements({ a: 9, d: 9, tx: 99, ty: 99 }),
  );
  const next = TextObject.translateText(state, translation.tx, translation.ty);
  expect(next.textMatrix).toEqual(
    matrixElements({ a: 2, d: 2, tx: 20, ty: 14 }),
  );
  expect(next.textLineMatrix).toEqual(
    matrixElements({ a: 9, d: 9, tx: 99, ty: 99 }),
  );
});

// 3. no-op 相当: tx=ty=0 で textMatrix 不変 (Tm != Tlm の dirty state で
//    translateLine が Tm を Tlm にリセットするのに対し translateText は Tm を保持する差分を固定)
test("translateText(state, 0, 0) は textMatrix を変更しない (no-op 相当, Tm は Tlm にリセットされない)", () => {
  const state = buildActive(
    matrixElements({ a: 5, d: 5, tx: 1, ty: 2 }),
    matrixElements({ tx: 72, ty: 720 }),
  );
  const next = TextObject.translateText(state, 0, 0);
  expect(next.textMatrix).toEqual(matrixElements({ a: 5, d: 5, tx: 1, ty: 2 }));
  expect(next.textLineMatrix).toEqual(matrixElements({ tx: 72, ty: 720 }));
  expect(next).not.toBe(state);
});

// 4. active フラグ保持 (active=true / inactive 双方, active のみ検証)
test("translateText は active フラグを保持する (active=true)", () => {
  const next = TextObject.translateText(TextObject.begin(), 1, 1);
  expect(next.active).toBe(true);
});
test("translateText は active フラグを保持する (inactive は false のまま)", () => {
  const next = TextObject.translateText(TextObject.inactive(), 1, 1);
  expect(next.active).toBe(false);
});

// 5. 元 state の不変性
test("translateText は引数 state の textMatrix / textLineMatrix を変更しない", () => {
  const translation = { tx: 5, ty: -3 } as const;

  const state = buildActive(
    matrixElements({ tx: 72, ty: 720 }),
    matrixElements({ tx: 72, ty: 720 }),
  );
  const next = TextObject.translateText(state, translation.tx, translation.ty);
  expect(state.textMatrix).toEqual(matrixElements({ tx: 72, ty: 720 }));
  expect(state.textLineMatrix).toEqual(matrixElements({ tx: 72, ty: 720 }));
  expect(next).not.toBe(state);
});

// 6. inactive state (active=false) で textMatrix のみ移動・active=false 維持
test("translateText は inactive state でも textMatrix のみ移動し active=false を維持する", () => {
  const translation = { tx: 7, ty: 9 } as const;

  const state = buildInactive(
    matrixElements({ a: 3, d: 3, tx: 4, ty: 5 }),
    matrixElements({ a: 6, d: 6, tx: 7, ty: 8 }),
  );
  const next = TextObject.translateText(state, translation.tx, translation.ty);
  expect(next.textMatrix).toEqual(
    matrixElements({ a: 3, d: 3, tx: 25, ty: 32 }),
  );
  expect(next.textLineMatrix).toEqual(
    matrixElements({ a: 6, d: 6, tx: 7, ty: 8 }),
  );
  expect(next.active).toBe(false);
});

// 7. textLineMatrix 据え置き明示検証 (参照据え置き: toBe(state.textLineMatrix))
// (1)(2) の toEqual 値比較と役割を分け、防御コピーせず参照を引き継ぐ実装方針を固定
// (translateLine との差分を明示)
test("translateText の戻り値の textLineMatrix は引数と同一参照で据え置かれる", () => {
  const translation = { tx: 5, ty: -3 } as const;

  const state = buildActive(
    matrixElements({ a: 2, d: 2, tx: 10, ty: 20 }),
    matrixElements({ a: 9, d: 9, tx: 99, ty: 99 }),
  );
  const next = TextObject.translateText(state, translation.tx, translation.ty);
  expect(next.textLineMatrix).toBe(state.textLineMatrix);
});
