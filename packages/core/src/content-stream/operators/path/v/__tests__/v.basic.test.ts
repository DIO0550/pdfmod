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
import { vHandler } from "../index";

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

const buildOperandStack = (operands: PdfObject[]): OperandStack => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  return operandStack;
};

test("`0 0 m 110 210 120 220 v` は current point を第1制御点にして曲線を追加する", () => {
  const operands = {
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;
  const curve = {
    controlX1: 0,
    controlY1: 0,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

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

test("既存 currentPath を保持し、元の segments を変更せずに曲線を追加する", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;
  const operands = {
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve = {
    controlX1: 30,
    controlY1: 40,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(start.x, start.y), PathSegment.lineTo(line.x, line.y)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);
  const beforeSegments = before.currentPath.segments;

  const result = vHandler(ctx);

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

test("`mHandler(100,200)` の後の v は m の座標を第1制御点にする", () => {
  const operandControlX2 = 100;
  const operandControlY2 = 200;
  const operands = {
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;
  const start = { x: 100, y: 200 } as const;
  const curve = {
    controlX1: 100,
    controlY1: 200,
    controlX2: 110,
    controlY2: 210,
    endX: 120,
    endY: 220,
  } as const;

  const moveResult = mHandler(
    buildContext([real(operandControlX2), real(operandControlY2)]),
  );
  assert(moveResult.ok);
  const operandStack = buildOperandStack([
    real(operands.controlX2),
    real(operands.controlY2),
    real(operands.endX),
    real(operands.endY),
  ]);

  const result = vHandler({
    operandStack,
    graphicsStateStack: moveResult.value.graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  });

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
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
  ]);
});

test("末尾 curveTo の終点を v の第1制御点にする", () => {
  const start = { x: 10, y: 20 } as const;
  const curve = {
    controlX1: 30,
    controlY1: 40,
    controlX2: 50,
    controlY2: 60,
    endX: 70,
    endY: 80,
  } as const;
  const operands = {
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve2 = {
    controlX1: 70,
    controlY1: 80,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [
      PathSegment.moveTo(start.x, start.y),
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
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments.at(-1)).toEqual(
    PathSegment.curveTo(
      curve2.controlX1,
      curve2.controlY1,
      curve2.controlX2,
      curve2.controlY2,
      curve2.endX,
      curve2.endY,
    ),
  );
});

test("末尾 close の後は subpath 開始点を v の第1制御点にする", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;
  const operands = {
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve = {
    controlX1: 10,
    controlY1: 20,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [
      PathSegment.moveTo(start.x, start.y),
      PathSegment.lineTo(line.x, line.y),
      PathSegment.close(),
    ],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments.at(-1)).toEqual(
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

test("末尾 rect の左下を v の第1制御点にする", () => {
  const rect = { x: 10, y: 20, width: 100, height: 50 } as const;
  const operands = {
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve = {
    controlX1: 10,
    controlY1: 20,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.rect(rect.x, rect.y, rect.width, rect.height)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments.at(-1)).toEqual(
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

test("v を連続適用すると2個目の第1制御点は1個目の終点になる", () => {
  const start = { x: 10, y: 20 } as const;
  const operands = {
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const operands2 = {
    controlX2: 500,
    controlY2: 600,
    endX: 700,
    endY: 800,
  } as const;
  const curve = {
    controlX1: 10,
    controlY1: 20,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
    endY: 400,
  } as const;
  const curve2 = {
    controlX1: 300,
    controlY1: 400,
    controlX2: 500,
    controlY2: 600,
    endX: 700,
    endY: 800,
  } as const;

  const firstContext = buildContextWithSegments(
    [PathSegment.moveTo(start.x, start.y)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const firstResult = vHandler(firstContext);
  assert(firstResult.ok);
  const secondOperandStack = buildOperandStack([
    real(operands2.controlX2),
    real(operands2.controlY2),
    real(operands2.endX),
    real(operands2.endY),
  ]);

  const secondResult = vHandler({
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
    controlX2: 110,
    controlY2: 210.5,
    endX: 120,
    endY: 220.25,
  } as const;
  const curve = {
    controlX1: 0,
    controlY1: 0,
    controlX2: 110,
    controlY2: 210.5,
    endX: 120,
    endY: 220.25,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      int(operands.controlX2),
      real(operands.controlY2),
      int(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments.at(-1)).toEqual(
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
  const operands = { controlX2: 1, controlY2: 2, endX: 3, endY: 4 } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("成功時に ctm と graphics state の線属性は不変", () => {
  const operands = { controlX2: 1, controlY2: 2, endX: 3, endY: 4 } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(operands.endY),
    ],
  );
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = vHandler(ctx);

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
])("境界値 $label を v の y3 に渡してもそのまま格納する", ({ value }) => {
  const operands = { controlX2: 100, controlY2: 200, endX: 300 } as const;
  const curve = {
    controlX1: 0,
    controlY1: 0,
    controlX2: 100,
    controlY2: 200,
    endX: 300,
  } as const;

  const ctx = buildContextWithSegments(
    [PathSegment.moveTo(0, 0)],
    [
      real(operands.controlX2),
      real(operands.controlY2),
      real(operands.endX),
      real(value),
    ],
  );

  const result = vHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.currentPath.segments.at(-1)).toEqual(
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      value,
    ),
  );
});
