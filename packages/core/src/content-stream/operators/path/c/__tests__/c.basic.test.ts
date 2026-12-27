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
import { mHandler } from "../../m/index";
import { cHandler } from "../index";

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

const buildContextWithCurrentPoint = (
  operands: PdfObject[],
): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const initialState = GraphicsState.create();
  const seededPath = CurrentPath.append(
    initialState.currentPath,
    PathSegment.moveTo(0, 0),
  );
  const seededState = GraphicsState.update(initialState, {
    currentPath: seededPath,
  });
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

const real = (value: number): PdfObject => ({ type: "real", value });
const int = (value: number): PdfObject => ({ type: "integer", value });

test("`100 200 110 210 120 220 c` で CurveTo が current point 確立済み path に append される", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(0, 0),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      operands.endY,
    ),
  ]);
});

test("既存 currentPath を持つ state から開始した場合、元 segment が保持され末尾に curveTo が追加される", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const initialState = GraphicsState.create();
  const seededPath = CurrentPath.append(
    CurrentPath.append(
      initialState.currentPath,
      PathSegment.moveTo(start.x, start.y),
    ),
    PathSegment.lineTo(line.x, line.y),
  );
  const seededState = GraphicsState.update(initialState, {
    currentPath: seededPath,
  });
  const beforeSegments = seededPath.segments;

  const operandStack = OperandStack.create();
  for (const operand of [
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]) {
    OperandStack.push(operandStack, operand);
  }
  const graphicsStateStack = GraphicsStateStack.create();
  const stackWithSeed = GraphicsStateStack.replaceCurrent(
    graphicsStateStack,
    seededState,
  );

  const result = cHandler({
    operandStack,
    graphicsStateStack: stackWithSeed,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      operands.endY,
    ),
  ]);
  expect(beforeSegments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);
});

test("`mHandler(10,20)` 実行後 `cHandler(30,40,50,60,70,80)` を実行すると [MoveTo, CurveTo] になる", () => {
  const operandControlX1 = 10;
  const operandControlY1 = 20;
  const operands = {
    controlX1: 30,
    controlY1: 40,
    controlX2: 50,
    controlY2: 60,
    endX: 70,
    endY: 80,
  } as const;
  const start = { x: 10, y: 20 } as const;

  const mCtx = buildContext([real(operandControlX1), real(operandControlY1)]);
  const mResult = mHandler(mCtx);
  assert(mResult.ok);

  const operandStack = OperandStack.create();
  for (const operand of [
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]) {
    OperandStack.push(operandStack, operand);
  }
  const result = cHandler({
    operandStack,
    graphicsStateStack: mResult.value.graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      operands.endY,
    ),
  ]);
});

test("連続 `c → c` で 2 つの CurveTo が append され、前 CurveTo は上書きされない", () => {
  const operands = {
    controlX1: 10,
    controlY1: 20,
    controlX2: 30,
    controlY2: 40,
    endX: 50,
    endY: 60,
  } as const;
  const operands2 = {
    controlX1: 70,
    controlY1: 80,
    controlX2: 90,
    controlY2: 100,
    endX: 110,
    endY: 120,
  } as const;

  const firstCtx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);
  const firstResult = cHandler(firstCtx);
  assert(firstResult.ok);

  const operandStack = OperandStack.create();
  for (const operand of [
    real(operands2.controlX1),
    real(operands2.controlY1),
    real(operands2.controlX2),
    real(operands2.controlY2),
    real(operands2.endX),
    real(operands2.endY),
  ]) {
    OperandStack.push(operandStack, operand);
  }
  const secondResult = cHandler({
    operandStack,
    graphicsStateStack: firstResult.value.graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(secondResult.ok);
  const current = GraphicsStateStack.current(
    secondResult.value.graphicsStateStack,
  );
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(0, 0),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      operands.endY,
    ),
    PathSegment.curveTo(
      operands2.controlX1,
      operands2.controlY1,
      operands2.controlX2,
      operands2.controlY2,
      operands2.endX,
      operands2.endY,
    ),
  ]);
});

test("integer / real 混在 operand が許容される (int/real 6 個ミックス)", () => {
  const operands = {
    controlX1: 10,
    controlY1: 20.5,
    controlX2: 30,
    controlY2: 40.5,
    endX: 50,
    endY: 60.5,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    int(operands.controlX1),
    real(operands.controlY1),
    int(operands.controlX2),
    real(operands.controlY2),
    int(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(0, 0),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      operands.endY,
    ),
  ]);
});

test("成功時 operandStack の depth は 0", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
});

test("成功時 result.value.operandStack は context.operandStack と同一参照 (in-place mutate)", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(result.ok);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("成功時 ctm / lineWidth / lineCap / lineJoin / miterLimit は不変", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = cHandler(ctx);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.ctm).toEqual(before.ctm);
  expect(after.lineWidth).toBe(before.lineWidth);
  expect(after.lineCap).toBe(before.lineCap);
  expect(after.lineJoin).toBe(before.lineJoin);
  expect(after.miterLimit).toBe(before.miterLimit);
});

test.each([
  { label: "0", value: 0 },
  { label: "negative", value: -1.5 },
  { label: "NaN", value: Number.NaN },
  { label: "Positive Infinity", value: Number.POSITIVE_INFINITY },
  { label: "Negative Infinity", value: Number.NEGATIVE_INFINITY },
])("境界値 $label が y3 に混入しても handler では検証せずそのまま CurveTo に格納する", ({
  value,
}) => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
  } as const;

  const ctx = buildContextWithCurrentPoint([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(value),
  ]);

  const result = cHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(0, 0),
    PathSegment.curveTo(
      operands.controlX1,
      operands.controlY1,
      operands.controlX2,
      operands.controlY2,
      operands.endX,
      value,
    ),
  ]);
});

test.each([
  { label: "0 個", count: 0 },
  { label: "1 個", count: 1 },
  { label: "2 個", count: 2 },
  { label: "3 個", count: 3 },
  { label: "4 個", count: 4 },
  { label: "5 個", count: 5 },
])("operand $label のとき OPERAND_MISSING を返し actual = pop 成功数", ({
  count,
}) => {
  const requiredOperands = 6;

  const operands: PdfObject[] = Array.from({ length: count }, () => real(1));
  const ctx = buildContext(operands);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.operatorName).toBe("c");
  expect(result.error.required).toBe(requiredOperands);
  expect(result.error.actual).toBe(count);
  expect(result.error.message).toBe(
    `Operator 'c' requires 6 operand(s), got ${count}`,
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
])("top (PDF 順 y3) が $label のとき TYPE_MISMATCH を返し depth は 5 (top のみ pop 済み)", ({
  label,
  operand,
}) => {
  const operandControlX1 = 100;
  const operandControlY1 = 200;
  const operandControlX2 = 110;
  const operandControlY2 = 210;
  const operandEndX = 120;
  const expectedDepth = 5;

  const ctx = buildContext([
    real(operandControlX1),
    real(operandControlY1),
    real(operandControlX2),
    real(operandControlY2),
    real(operandEndX),
    operand,
  ]);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.operatorName).toBe("c");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe(label);
  expect(result.error.message).toBe(
    `Operator 'c' expected number operand, got ${label}`,
  );
  expect(OperandStack.depth(ctx.operandStack)).toBe(expectedDepth);
});

test("bottom (PDF 順 x1) が boolean のとき TYPE_MISMATCH を返し depth は 0 (6 個 pop 済み)", () => {
  const operandControlY1 = 200;
  const operandControlX2 = 110;
  const operandControlY2 = 210;
  const operandEndX = 120;
  const operandEndY = 220;

  const bottom: PdfObject = { type: "boolean", value: true };
  const ctx = buildContext([
    bottom,
    real(operandControlY1),
    real(operandControlX2),
    real(operandControlY2),
    real(operandEndX),
    real(operandEndY),
  ]);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.actual).toBe("boolean");
  expect(OperandStack.depth(ctx.operandStack)).toBe(0);
});

test("中間 operand (PDF 順 x2 = LIFO 4 個目) が boolean のとき TYPE_MISMATCH を返し depth は 2 (部分消費の復元なし)", () => {
  const operandControlX1 = 100;
  const operandControlY1 = 200;
  const operandControlY2 = 210;
  const operandEndX = 120;
  const operandEndY = 220;

  const middle: PdfObject = { type: "boolean", value: true };
  const ctx = buildContext([
    real(operandControlX1),
    real(operandControlY1),
    middle,
    real(operandControlY2),
    real(operandEndX),
    real(operandEndY),
  ]);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.operatorName).toBe("c");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe("boolean");
  expect(result.error.message).toBe(
    "Operator 'c' expected number operand, got boolean",
  );
  expect(OperandStack.depth(ctx.operandStack)).toBe(2);
});

test("current point 未確立 (currentPath が空) のとき NO_CURRENT_POINT を返し path に append しない", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContext([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_PATH_NO_CURRENT_POINT");
  expect(result.error.operatorName).toBe("c");
  expect(result.error.message).toBe(
    "Operator 'c' requires a current point established by a prior 'm' or 're'",
  );
  const current = GraphicsStateStack.current(ctx.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([]);
});

test("NO_CURRENT_POINT 時に operand stack は (TYPE_MISMATCH と同様) 復元しない", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContext([
    real(operands.controlX1),
    real(operands.controlY1),
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = cHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_PATH_NO_CURRENT_POINT");
  expect(OperandStack.depth(ctx.operandStack)).toBe(0);
});
