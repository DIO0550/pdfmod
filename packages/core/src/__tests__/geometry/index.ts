/** PDF の矩形は始点・対角点の順。逆向きの入力も正規化せずに渡す。 */
export function boxCoordinates({
  x1 = 0,
  y1 = 0,
  x2,
  y2,
}: {
  readonly x1?: number;
  readonly y1?: number;
  readonly x2: number;
  readonly y2: number;
}): [number, number, number, number] {
  return [x1, y1, x2, y2];
}

/** PDF の行列 [a b c d e f]。省略した項は単位行列と同じ。 */
export function matrixElements({
  a = 1,
  b = 0,
  c = 0,
  d = 1,
  tx = 0,
  ty = 0,
}: {
  readonly a?: number;
  readonly b?: number;
  readonly c?: number;
  readonly d?: number;
  readonly tx?: number;
  readonly ty?: number;
}): [number, number, number, number, number, number] {
  return [a, b, c, d, tx, ty];
}
