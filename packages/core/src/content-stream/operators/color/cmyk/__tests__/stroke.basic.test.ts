import { assert, expect, test } from "vitest";
import { matrixElements } from "../../../../../__tests__/geometry/index";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import {
  Color,
  ColorSpace,
  CurrentPath,
  GraphicsState,
  GraphicsStateStack,
  LineCap,
  LineJoin,
  Matrix,
} from "../../../../graphics-state/index";
import { PathSegment } from "../../../../graphics-state/path-segment/index";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { KHandler } from "../stroke";

// 入力配列は push 順 = content stream 出現順 (c, m, y, k)。
// pop は LIFO なので handler 内では k, y, m, c の順で取り出される。
const buildContext = (operands: PdfObject[]): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const graphicsStateStack = GraphicsStateStack.create();
  return {
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  };
};

const real = (value: number): PdfObject => ({ type: "real", value });
const int = (value: number): PdfObject => ({ type: "integer", value });

test("`1 0 0 0 K` で strokeColor=Color.cmyk(1, 0, 0, 0) / strokeColorSpace=deviceCMYK() になる", () => {
  const ctx = buildContext([real(1), real(0), real(0), real(0)]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.strokeColor).toEqual(Color.cmyk(1, 0, 0, 0));
  expect(current.strokeColorSpace).toEqual(ColorSpace.deviceCMYK());
});

test.each([
  { label: "0.2 0.4 0.6 0.8", c: 0.2, m: 0.4, y: 0.6, k: 0.8 },
  { label: "all zero", c: 0, m: 0, y: 0, k: 0 },
  { label: "all one", c: 1, m: 1, y: 1, k: 1 },
])("値 $label が Color.cmyk にそのまま反映される", ({ c, m, y, k }) => {
  const ctx = buildContext([real(c), real(m), real(y), real(k)]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.strokeColor).toEqual(Color.cmyk(c, m, y, k));
  expect(current.strokeColorSpace).toEqual(ColorSpace.deviceCMYK());
});

test("integer/real 混在 operand でも Color.cmyk が正しく組み立てられる", () => {
  const operands = { cyan: 0, magenta: 0.5, yellow: 1, black: 0.25 } as const;

  const ctx = buildContext([
    int(operands.cyan),
    real(operands.magenta),
    int(operands.yellow),
    real(operands.black),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.strokeColor).toEqual(
    Color.cmyk(
      operands.cyan,
      operands.magenta,
      operands.yellow,
      operands.black,
    ),
  );
});

test("初期 fillColor=rgb(0.7, 0.8, 0.9) を seed しても K 実行後 fill 系は完全一致で保持される", () => {
  const inputMagenta = 0.2;
  const inputYellow = 0.4;
  const inputBlack = 0.6;
  const inputExtra = 0.8;
  const rgb = { red: 0.7, green: 0.8, blue: 0.9 } as const;
  const cmyk = { cyan: 0.2, magenta: 0.4, yellow: 0.6, black: 0.8 } as const;

  const operandStack = OperandStack.create();
  OperandStack.push(operandStack, real(inputMagenta));
  OperandStack.push(operandStack, real(inputYellow));
  OperandStack.push(operandStack, real(inputBlack));
  OperandStack.push(operandStack, real(inputExtra));
  const baseStack = GraphicsStateStack.create();
  const base = GraphicsStateStack.current(baseStack);
  const seeded = GraphicsState.update(base, {
    fillColor: Color.rgb(rgb.red, rgb.green, rgb.blue),
    fillColorSpace: ColorSpace.deviceRGB(),
  });
  const graphicsStateStack = GraphicsStateStack.replaceCurrent(
    baseStack,
    seeded,
  );

  const result = KHandler({
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.fillColor).toEqual(Color.rgb(rgb.red, rgb.green, rgb.blue));
  expect(current.fillColorSpace).toEqual(ColorSpace.deviceRGB());
  expect(current.strokeColor).toEqual(
    Color.cmyk(cmyk.cyan, cmyk.magenta, cmyk.yellow, cmyk.black),
  );
});

test("成功時 pop で operand stack が空になる (depth 0)", () => {
  const operands = {
    cyan: 0.2,
    magenta: 0.4,
    yellow: 0.6,
    black: 0.8,
  } as const;

  const ctx = buildContext([
    real(operands.cyan),
    real(operands.magenta),
    real(operands.yellow),
    real(operands.black),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
});

test("operand stack に余剰要素 (5 個) がある場合、末尾 4 個だけ pop し残り 1 個 (42) は保持", () => {
  const extraValue = 42;
  const operands = {
    cyan: 0.2,
    magenta: 0.4,
    yellow: 0.6,
    black: 0.8,
  } as const;

  const extra = int(extraValue);
  const ctx = buildContext([
    extra,
    real(operands.cyan),
    real(operands.magenta),
    real(operands.yellow),
    real(operands.black),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.strokeColor).toEqual(
    Color.cmyk(
      operands.cyan,
      operands.magenta,
      operands.yellow,
      operands.black,
    ),
  );
  expect(OperandStack.depth(result.value.operandStack)).toBe(1);
  const top = OperandStack.peek(result.value.operandStack);
  assert(top.some);
  expect(top.value).toEqual(extra);
});

test("成功時 result.value.operandStack は context.operandStack と同一参照", () => {
  const operands = {
    cyan: 0.2,
    magenta: 0.4,
    yellow: 0.6,
    black: 0.8,
  } as const;

  const ctx = buildContext([
    real(operands.cyan),
    real(operands.magenta),
    real(operands.yellow),
    real(operands.black),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("成功時 fillColor / fillColorSpace は不変", () => {
  const operands = {
    cyan: 0.2,
    magenta: 0.4,
    yellow: 0.6,
    black: 0.8,
  } as const;

  const ctx = buildContext([
    real(operands.cyan),
    real(operands.magenta),
    real(operands.yellow),
    real(operands.black),
  ]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = KHandler(ctx);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.fillColor).toEqual(before.fillColor);
  expect(after.fillColorSpace).toEqual(before.fillColorSpace);
});

test("成功時 非デフォルトの ctm / lineWidth / lineCap / lineJoin / miterLimit / currentPath を seed しても全て不変", () => {
  const inputMagenta = 0.2;
  const inputYellow = 0.4;
  const inputBlack = 0.6;
  const inputExtra = 0.8;
  const line = { x: 3, y: 4 } as const;
  const expectedLineWidth = 2.5;
  const expectedMiterLimit = 4;
  const cmyk = { cyan: 0.2, magenta: 0.4, yellow: 0.6, black: 0.8 } as const;

  const operandStack = OperandStack.create();
  OperandStack.push(operandStack, real(inputMagenta));
  OperandStack.push(operandStack, real(inputYellow));
  OperandStack.push(operandStack, real(inputBlack));
  OperandStack.push(operandStack, real(inputExtra));

  const baseStack = GraphicsStateStack.create();
  const base = GraphicsStateStack.current(baseStack);
  const seededCtm = Matrix.create(
    ...matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }),
  );
  const seededPath = CurrentPath.append(
    CurrentPath.append(CurrentPath.empty(), PathSegment.moveTo(1, 2)),
    PathSegment.lineTo(line.x, line.y),
  );
  const seeded = GraphicsState.update(base, {
    ctm: seededCtm,
    lineWidth: 2.5,
    lineCap: LineCap.create(1),
    lineJoin: LineJoin.create(2),
    miterLimit: 4,
    currentPath: seededPath,
  });
  const graphicsStateStack = GraphicsStateStack.replaceCurrent(
    baseStack,
    seeded,
  );

  const result = KHandler({
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.ctm).toEqual(seededCtm);
  expect(after.lineWidth).toBe(expectedLineWidth);
  expect(after.lineCap).toBe(LineCap.create(1));
  expect(after.lineJoin).toBe(LineJoin.create(2));
  expect(after.miterLimit).toBe(expectedMiterLimit);
  expect(after.currentPath).toEqual(seededPath);
  expect(after.strokeColor).toEqual(
    Color.cmyk(cmyk.cyan, cmyk.magenta, cmyk.yellow, cmyk.black),
  );
});

test.each([
  { label: "negative c", c: -0.1, m: 0, y: 0, k: 0 },
  { label: "negative k", c: 0, m: 0, y: 0, k: -1 },
  { label: "c > 1", c: 1.5, m: 0, y: 0, k: 0 },
  { label: "k > 1", c: 0, m: 0, y: 0, k: 2 },
])("境界値 $label は検証せず Color.cmyk にそのまま透過する", ({
  c,
  m,
  y,
  k,
}) => {
  const ctx = buildContext([real(c), real(m), real(y), real(k)]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.strokeColor).toEqual(Color.cmyk(c, m, y, k));
});

test("NaN operand を渡しても handler はエラーを返さず Color.cmyk の各成分が NaN になる", () => {
  const ctx = buildContext([
    real(Number.NaN),
    real(Number.NaN),
    real(Number.NaN),
    real(Number.NaN),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  assert(current.strokeColor.kind === "cmyk");
  expect(Number.isNaN(current.strokeColor.c)).toBe(true);
  expect(Number.isNaN(current.strokeColor.m)).toBe(true);
  expect(Number.isNaN(current.strokeColor.y)).toBe(true);
  expect(Number.isNaN(current.strokeColor.k)).toBe(true);
});

test("+Infinity / -Infinity operand を渡しても handler はエラーを返さず Color.cmyk にそのまま透過する", () => {
  const ctx = buildContext([
    real(Number.POSITIVE_INFINITY),
    real(Number.NEGATIVE_INFINITY),
    real(Number.POSITIVE_INFINITY),
    real(Number.NEGATIVE_INFINITY),
  ]);

  const result = KHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  assert(current.strokeColor.kind === "cmyk");
  expect(current.strokeColor.c).toBe(Number.POSITIVE_INFINITY);
  expect(current.strokeColor.m).toBe(Number.NEGATIVE_INFINITY);
  expect(current.strokeColor.y).toBe(Number.POSITIVE_INFINITY);
  expect(current.strokeColor.k).toBe(Number.NEGATIVE_INFINITY);
});
