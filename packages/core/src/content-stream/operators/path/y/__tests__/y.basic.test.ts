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
import { yHandler } from "../index";

const real = (value: number): PdfObject => ({ type: "real", value });
const int = (value: number): PdfObject => ({ type: "integer", value });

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

const buildOperandStack = (operands: PdfObject[]): OperandStack => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  return operandStack;
};

test("`0 0 m 110 210 120 220 y` は第2制御点を終点にして曲線を追加する", () => {
  const operands = {
    controlX1: 110,
    controlY1: 210,
    endX: 120,
    endY: 220,
  } as const;
  const curve = {
    controlX1: 110,
    controlY1: 210,
    controlX2: 120,
    controlY2: 220,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = yHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(0, 0),
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
  ]);
});

test("y の第2制御点は常に終点と同じ x3 / y3 になる", () => {
  const start = { x: 10, y: 20 } as const;
  const operands = {
    controlX1: 100,
    controlY1: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 300,
    controlY2: 400,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(start.x, start.y)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = yHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments[1]).toEqual(
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
  );
});

test("current point の座標が異なっても同じ operand から同じ曲線を生成する", () => {
  const operands = {
    controlX1: 100,
    controlY1: 200,
    endX: 300,
    endY: 400,
  } as const;
  const start = { x: 900, y: 800 } as const;

  const firstResult = yHandler(
    buildContextWithSegments(
      [PathSegment.moveTo(0, 0)],
      [
        real(operands.controlX1),
        real(operands.controlY1),
        real(operands.endX),
        real(operands.endY),
      ],
    ),
  );
  const secondResult = yHandler(
    buildContextWithSegments(
      [PathSegment.moveTo(start.x, start.y)],
      [
        real(operands.controlX1),
        real(operands.controlY1),
        real(operands.endX),
        real(operands.endY),
      ],
    ),
  );

  assert(firstResult.ok);
  assert(secondResult.ok);
  const firstCurrent = GraphicsStateStack.current(
    firstResult.value.graphicsStateStack,
  );
  const secondCurrent = GraphicsStateStack.current(
    secondResult.value.graphicsStateStack,
  );
  expect(firstCurrent.currentPath.segments[1]).toEqual(
    secondCurrent.currentPath.segments[1],
  );
});

test("既存 currentPath を保持し、元の segments を変更せずに曲線を追加する", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;
  const operands = {
    controlX1: 100,
    controlY1: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 300,
    controlY2: 400,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(start.x, start.y), PathSegment.lineTo(line.x, line.y)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);
  const beforeSegments = before.currentPath.segments;

  const result = yHandler(ctx);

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
  ]);
  expect(before.currentPath.segments).toBe(beforeSegments);
  expect(beforeSegments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);
});

test("y を連続適用すると2個の曲線を順に append する", () => {
  const start = { x: 10, y: 20 } as const;
  const operands = {
    controlX1: 100,
    controlY1: 200,
    endX: 300,
    endY: 400,
  } as const;
  const operands2 = {
    controlX1: 500,
    controlY1: 600,
    endX: 700,
    endY: 800,
  } as const;
  const curve = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 300,
    controlY2: 400,
    endX: 300,
    endY: 400,
  } as const;
  const curve2 = {
    controlX1: 500,
    controlY1: 600,
    controlX2: 700,
    controlY2: 800,
    endX: 700,
    endY: 800,
  } as const;

  const firstContext = buildContextWithSegments(
    [PathSegment.moveTo(start.x, start.y)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const firstResult = yHandler(firstContext);
  assert(firstResult.ok);
  const secondOperandStack = buildOperandStack([
    real(operands2.controlX1),
    real(operands2.controlY1),
    real(operands2.endX),
    real(operands2.endY),
  ]);

  const secondResult = yHandler({
    operandStack: secondOperandStack,
    graphicsStateStack: firstResult.value.graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(secondResult.ok);
  const current = GraphicsStateStack.current(
    secondResult.value.graphicsStateStack,
  );
  expect(current.currentPath.segments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
    PathSegment.curveTo(
      curve2.controlX1,
      curve2.controlY1,
      curve2.controlX2,
      curve2.controlY2,
      curve2.endX,
      curve2.endY,
    ),
  ]);
});

test("integer と real の operand を混在させても数値として格納する", () => {
  const operands = {
    controlX1: 110,
    controlY1: 210.5,
    endX: 120,
    endY: 220.25,
  } as const;
  const curve = {
    controlX1: 110,
    controlY1: 210.5,
    controlX2: 120,
    controlY2: 220.25,
    endX: 120,
    endY: 220.25,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      int(operands.controlX1),
      real(operands.controlY1),
      int(operands.endX),
      real(operands.endY),
    ],
  );

  const result = yHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments[1]).toEqual(
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
  );
});

test("成功時に operand stack を使い切り、入力と同一参照を返す", () => {
  const operands = { controlX1: 1, controlY1: 2, endX: 3, endY: 4 } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = yHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("成功時に ctm と graphics state の線属性は不変", () => {
  const operands = { controlX1: 1, controlY1: 2, endX: 3, endY: 4 } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = yHandler(ctx);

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
])("境界値 $label を y の y3 に渡してもそのまま格納する", ({ value }) => {
  const operands = { controlX1: 100, controlY1: 200, endX: 300 } as const;
  const curve = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 300,
    endX: 300,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX1),
      real(operands.controlY1),
      real(operands.endX),
      real(value),
    ],
  );

  const result = yHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments[1]).toEqual(
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      value,
      curve.endX,
      value,
    ),
  );
});
