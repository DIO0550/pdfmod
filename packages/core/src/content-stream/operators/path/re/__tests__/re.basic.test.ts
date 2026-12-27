import { assert, expect, test } from "vitest";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import {
  CurrentPath,
  GraphicsState,
  GraphicsStateStack,
} from "../../../../graphics-state/index";
import { PathSegment } from "../../../../graphics-state/path-segment";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { reHandler } from "../index";

const real = (value: number): PdfObject => ({ type: "real", value });
const int = (value: number): PdfObject => ({ type: "integer", value });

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

const buildContextWithSegments = (
  segments: PathSegment[],
  operands: PdfObject[] = [],
): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const initialState = GraphicsState.create();
  let path = initialState.currentPath;
  for (const segment of segments) {
    path = CurrentPath.append(path, segment);
  }
  const seededState = GraphicsState.update(initialState, { currentPath: path });
  const graphicsStateStack = GraphicsStateStack.replaceCurrent(
    GraphicsStateStack.create(),
    seededState,
  );
  return {
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  };
};

test("`100 100 200 150 re` で PathSegment.rect(100,100,200,150) が空 currentPath に append される", () => {
  const operands = { x: 100, y: 100, width: 200, height: 150 } as const;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.rect(operands.x, operands.y, operands.width, operands.height),
  ]);
});

test("`10 20 30 40 re` で x=10 / y=20 / width=30 / height=40 が PDF 順で格納される", () => {
  const operands = { x: 10, y: 20, width: 30, height: 40 } as const;
  const expectedX = 10;
  const expectedY = 20;
  const expectedWidth = 30;
  const expectedHeight = 40;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  const [segment] = current.currentPath.segments;
  assert(segment.kind === "rect");
  expect(segment.x).toBe(expectedX);
  expect(segment.y).toBe(expectedY);
  expect(segment.width).toBe(expectedWidth);
  expect(segment.height).toBe(expectedHeight);
});

test("成功時 operandStack の depth は 0 かつ result.value.operandStack は同一参照", () => {
  const operands = { x: 1, y: 2, width: 3, height: 4 } as const;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);

  const result = reHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("integer / real 混在 operand (int(100) real(150.5) int(200) real(75.25)) が許容される", () => {
  const operands = { x: 100, y: 150.5, width: 200, height: 75.25 } as const;

  const ctx = buildContext([
    int(operands.x),
    real(operands.y),
    int(operands.width),
    real(operands.height),
  ]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.rect(operands.x, operands.y, operands.width, operands.height),
  ]);
});

test("既存 currentPath ([moveTo, lineTo, curveTo]) の末尾に rect が追加され元 segments が保持される", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;
  const curve = {
    controlX1: 50,
    controlY1: 60,
    controlX2: 70,
    controlY2: 80,
    endX: 90,
    endY: 100,
  } as const;
  const operands = { x: 200, y: 300, width: 40, height: 60 } as const;

  const ctx = buildContextWithSegments(
    [
      PathSegment.moveTo(start.x, start.y),
      PathSegment.lineTo(line.x, line.y),
      PathSegment.curveTo(
        curve.controlX1,
        curve.controlY1,
        curve.controlX2,
        curve.controlY2,
        curve.endX,
        curve.endY,
      ),
    ],
    [
      real(operands.x),
      real(operands.y),
      real(operands.width),
      real(operands.height),
    ],
  );

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
    PathSegment.rect(operands.x, operands.y, operands.width, operands.height),
  ]);
});

test("成功時 ctm / lineWidth / lineCap / lineJoin / miterLimit は不変", () => {
  const operands = { x: 0, y: 0, width: 100, height: 100 } as const;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = reHandler(ctx);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.ctm).toEqual(before.ctm);
  expect(after.lineWidth).toBe(before.lineWidth);
  expect(after.lineCap).toEqual(before.lineCap);
  expect(after.lineJoin).toEqual(before.lineJoin);
  expect(after.miterLimit).toBe(before.miterLimit);
});

test("width / height が 0 でも rect(0,0,0,0) がそのまま append される (reject しない)", () => {
  const ctx = buildContext([real(0), real(0), real(0), real(0)]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([PathSegment.rect(0, 0, 0, 0)]);
});

test("width / height が負値 (-50 / -100) でも rect(100,100,-50,-100) がそのまま append される", () => {
  const operands = { x: 100, y: 100, width: -50, height: -100 } as const;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.rect(operands.x, operands.y, operands.width, operands.height),
  ]);
});

test.each([
  { label: "NaN at x", x: Number.NaN, y: 0, w: 0, h: 0 },
  { label: "NaN at y", x: 0, y: Number.NaN, w: 0, h: 0 },
  {
    label: "+Infinity at width",
    x: 0,
    y: 0,
    w: Number.POSITIVE_INFINITY,
    h: 0,
  },
  {
    label: "-Infinity at width",
    x: 0,
    y: 0,
    w: Number.NEGATIVE_INFINITY,
    h: 0,
  },
  {
    label: "+Infinity at height",
    x: 0,
    y: 0,
    w: 0,
    h: Number.POSITIVE_INFINITY,
  },
  {
    label: "-Infinity at height",
    x: 0,
    y: 0,
    w: 0,
    h: Number.NEGATIVE_INFINITY,
  },
])("$label が混入しても検証せずそのまま格納する", ({ x, y, w, h }) => {
  const ctx = buildContext([real(x), real(y), real(w), real(h)]);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([PathSegment.rect(x, y, w, h)]);
});

test("空 currentPath (current point 未確立) でも `re` は正常に append される", () => {
  const operands = { x: 10, y: 20, width: 30, height: 40 } as const;

  const ctx = buildContext([
    real(operands.x),
    real(operands.y),
    real(operands.width),
    real(operands.height),
  ]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);
  expect(CurrentPath.isEmpty(before.currentPath)).toBe(true);

  const result = reHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.rect(operands.x, operands.y, operands.width, operands.height),
  ]);
});

test.each([
  { label: "0 個", count: 0 },
  { label: "1 個", count: 1 },
  { label: "2 個", count: 2 },
  { label: "3 個", count: 3 },
])("operand $label のとき OPERAND_MISSING を返し actual = pop 成功数", ({
  count,
}) => {
  const requiredOperands = 4;

  const operands: PdfObject[] = Array.from({ length: count }, () => real(1));
  const ctx = buildContext(operands);

  const result = reHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.operatorName).toBe("re");
  expect(result.error.required).toBe(requiredOperands);
  expect(result.error.actual).toBe(count);
  expect(result.error.message).toBe(
    `Operator 're' requires 4 operand(s), got ${count}`,
  );
});

test.each([
  { label: "null", operand: { type: "null" } satisfies PdfObject },
  {
    label: "name",
    operand: { type: "name", value: "Foo" } satisfies PdfObject,
  },
  {
    label: "boolean",
    operand: { type: "boolean", value: true } satisfies PdfObject,
  },
  {
    label: "string",
    operand: {
      type: "string",
      value: new TextEncoder().encode("a"),
      encoding: "literal",
    } satisfies PdfObject,
  },
  {
    label: "array",
    operand: { type: "array", elements: [] } satisfies PdfObject,
  },
  {
    label: "dictionary",
    operand: { type: "dictionary", entries: new Map() } satisfies PdfObject,
  },
  {
    label: "indirect-ref",
    operand: {
      type: "indirect-ref",
      objectNumber: 1,
      generationNumber: 0,
    } satisfies PdfObject,
  },
  {
    label: "stream",
    operand: {
      type: "stream",
      dictionary: { type: "dictionary", entries: new Map() },
      data: new Uint8Array(),
    } satisfies PdfObject,
  },
])("top (PDF 順 height) が $label のとき TYPE_MISMATCH を返し depth は 3 (top のみ pop 済み)", ({
  label,
  operand,
}) => {
  const operandX = 100;
  const operandY = 100;
  const operandWidth = 200;
  const expectedDepth = 3;

  const ctx = buildContext([
    real(operandX),
    real(operandY),
    real(operandWidth),
    operand,
  ]);

  const result = reHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.operatorName).toBe("re");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe(label);
  expect(result.error.message).toBe(
    `Operator 're' expected number operand, got ${label}`,
  );
  expect(OperandStack.depth(ctx.operandStack)).toBe(expectedDepth);
});

test("LIFO 2 個目 (PDF 順 width) が boolean のとき TYPE_MISMATCH を返し depth は 2 (部分消費の復元なし)", () => {
  const operandX = 100;
  const operandY = 100;
  const operandHeight = 150;

  const bad: PdfObject = { type: "boolean", value: true };
  const ctx = buildContext([
    real(operandX),
    real(operandY),
    bad,
    real(operandHeight),
  ]);

  const result = reHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.actual).toBe("boolean");
  expect(OperandStack.depth(ctx.operandStack)).toBe(2);
});

test("LIFO 3 個目 (PDF 順 y) が boolean のとき TYPE_MISMATCH を返し depth は 1", () => {
  const operandX = 100;
  const operandWidth = 200;
  const operandHeight = 150;

  const bad: PdfObject = { type: "boolean", value: true };
  const ctx = buildContext([
    real(operandX),
    bad,
    real(operandWidth),
    real(operandHeight),
  ]);

  const result = reHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.actual).toBe("boolean");
  expect(OperandStack.depth(ctx.operandStack)).toBe(1);
});

test("LIFO 4 個目 (PDF 順 x = bottom) が boolean のとき TYPE_MISMATCH を返し depth は 0 (4 個 pop 済み)", () => {
  const operandY = 100;
  const operandWidth = 200;
  const operandHeight = 150;

  const bad: PdfObject = { type: "boolean", value: true };
  const ctx = buildContext([
    bad,
    real(operandY),
    real(operandWidth),
    real(operandHeight),
  ]);

  const result = reHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.actual).toBe("boolean");
  expect(OperandStack.depth(ctx.operandStack)).toBe(0);
});
