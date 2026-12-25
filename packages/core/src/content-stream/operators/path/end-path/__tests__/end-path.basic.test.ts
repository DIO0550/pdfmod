import { assert, expect, test } from "vitest";
import { matrixElements } from "../../../../../__tests__/geometry/index";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import { none, type Option, some } from "../../../../../utils/option/index";
import {
  ClippingRule,
  CurrentPath,
  GraphicsState,
  GraphicsStateStack,
  LineCap,
  LineJoin,
  Matrix,
} from "../../../../graphics-state/index";
import { PathSegment } from "../../../../graphics-state/path-segment";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { fillHandler } from "../../fill";
import { fillStrokeHandler } from "../../fill-stroke";
import { strokeHandler } from "../../stroke";
import { endPathHandler } from "../index";

const real = (value: number): PdfObject => ({ type: "real", value });

const buildContext = (operands: PdfObject[]): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  return {
    operandStack,
    graphicsStateStack: GraphicsStateStack.create(),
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

const buildContextWithGraphicsState = (
  state: GraphicsState,
  operands: PdfObject[] = [],
): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const graphicsStateStack = GraphicsStateStack.replaceCurrent(
    GraphicsStateStack.create(),
    state,
  );
  return {
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  };
};

test("re 済み path に n を実行すると currentPath が空になる", () => {
  const rect = { x: 100, y: 100, width: 300, height: 400 } as const;

  const context = buildContextWithSegments([
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
  ]);

  const result = endPathHandler(context);

  assert(result.ok);
  expect(
    CurrentPath.isEmpty(
      GraphicsStateStack.current(result.value.graphicsStateStack).currentPath,
    ),
  ).toBe(true);
});

test("m l close 済みの閉じた path も n で破棄できる", () => {
  const line = { x: 10, y: 10 } as const;

  const context = buildContextWithSegments([
    PathSegment.moveTo(0, 0),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
  ]);

  const result = endPathHandler(context);

  assert(result.ok);
  expect(
    CurrentPath.isEmpty(
      GraphicsStateStack.current(result.value.graphicsStateStack).currentPath,
    ),
  ).toBe(true);
});

test("fillHandler / strokeHandler / fillStrokeHandler とは別の関数実体である", () => {
  expect(endPathHandler).not.toBe(fillHandler);
  expect(endPathHandler).not.toBe(strokeHandler);
  expect(endPathHandler).not.toBe(fillStrokeHandler);
});

test("operand を pop しない", () => {
  const rect = { x: 100, y: 100, width: 300, height: 400 } as const;

  const context = buildContextWithSegments(
    [PathSegment.rect(rect.x, rect.y, rect.width, rect.height)],
    [real(1), real(2)],
  );
  const depthBefore = OperandStack.depth(context.operandStack);
  const peekBefore = OperandStack.peek(context.operandStack);

  const result = endPathHandler(context);

  assert(result.ok);
  expect(result.value.operandStack).toBe(context.operandStack);
  expect(OperandStack.depth(result.value.operandStack)).toBe(depthBefore);
  const peekAfter = OperandStack.peek(result.value.operandStack);
  assert(peekBefore.some);
  assert(peekAfter.some);
  expect(peekAfter.value).toEqual(real(2));
});

test("空 path への n は no-op で graphicsStateStack を同一参照に保つ", () => {
  const context = buildContext([]);

  const result = endPathHandler(context);

  assert(result.ok);
  expect(result.value.graphicsStateStack).toBe(context.graphicsStateStack);
  expect(
    CurrentPath.isEmpty(
      GraphicsStateStack.current(result.value.graphicsStateStack).currentPath,
    ),
  ).toBe(true);
});

test("graphics state の全フィールドを保持する", () => {
  const rect = { x: 100, y: 100, width: 300, height: 400 } as const;
  const expectedLineWidth = 5;
  const expectedMiterLimit = 20;

  const baseState = GraphicsState.create();
  const path = CurrentPath.append(
    baseState.currentPath,
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
  );
  const seededCtm = Matrix.create(
    ...matrixElements({ a: 2, d: 3, tx: 10, ty: 20 }),
  );
  const seededLineCap = LineCap.create(2);
  const seededLineJoin = LineJoin.create(2);
  const seededState = GraphicsState.update(baseState, {
    currentPath: path,
    ctm: seededCtm,
    lineWidth: 5,
    lineCap: seededLineCap,
    lineJoin: seededLineJoin,
    miterLimit: 20,
  });
  const context = buildContextWithGraphicsState(seededState);

  const result = endPathHandler(context);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.currentPath.segments).toEqual([]);
  expect(after.ctm).toBe(seededCtm);
  expect(after.lineWidth).toBe(expectedLineWidth);
  expect(after.lineCap).toBe(seededLineCap);
  expect(after.lineJoin).toBe(seededLineJoin);
  expect(after.miterLimit).toBe(expectedMiterLimit);
});

test("n を連続実行しても 2 回目は no-op で成功する", () => {
  const rect = { x: 100, y: 100, width: 300, height: 400 } as const;

  const context = buildContextWithSegments([
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
  ]);

  const first = endPathHandler(context);
  assert(first.ok);
  const second = endPathHandler(first.value);

  assert(second.ok);
  expect(
    CurrentPath.isEmpty(
      GraphicsStateStack.current(second.value.graphicsStateStack).currentPath,
    ),
  ).toBe(true);
});
const stateWith = (
  pendingClip: Option<ClippingRule>,
  segments: PathSegment[],
): GraphicsState => {
  const initial = GraphicsState.create();
  let path = initial.currentPath;
  for (const segment of segments) {
    path = CurrentPath.append(path, segment);
  }
  return GraphicsState.update(initial, { pendingClip, currentPath: path });
};

test("W n の主用途どおり `n` は pendingClip を消費して path も破棄する", () => {
  const start = { x: 100, y: 100 } as const;
  const line = { x: 200, y: 200 } as const;

  const ctx = buildContextWithGraphicsState(
    stateWith(some(ClippingRule.nonzero()), [
      PathSegment.moveTo(start.x, start.y),
      PathSegment.lineTo(line.x, line.y),
    ]),
  );

  const result = endPathHandler(ctx);

  assert(result.ok);
  const state = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(state.pendingClip.some).toBe(false);
  expect(CurrentPath.isEmpty(state.currentPath)).toBe(true);
});

test("pendingClip が none のとき `n` は従来どおり path だけを破棄する", () => {
  const ctx = buildContextWithGraphicsState(
    stateWith(none, [PathSegment.moveTo(0, 0)]),
  );

  const result = endPathHandler(ctx);

  assert(result.ok);
  const state = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(CurrentPath.isEmpty(state.currentPath)).toBe(true);
  expect(state.pendingClip.some).toBe(false);
  expect(result.value.operandStack).toBe(ctx.operandStack);
});

test("空 path でも pendingClip が some なら `n` は消費する", () => {
  const ctx = buildContextWithGraphicsState(
    stateWith(some(ClippingRule.evenOdd()), []),
  );

  const result = endPathHandler(ctx);

  assert(result.ok);
  expect(
    GraphicsStateStack.current(result.value.graphicsStateStack).pendingClip
      .some,
  ).toBe(false);
  expect(result.value.graphicsStateStack).not.toBe(ctx.graphicsStateStack);
});

test("空 path かつ pendingClip が none なら `n` は完全な no-op になる", () => {
  const ctx = buildContextWithGraphicsState(stateWith(none, []));

  const result = endPathHandler(ctx);

  assert(result.ok);
  expect(result.value.graphicsStateStack).toBe(ctx.graphicsStateStack);
});
