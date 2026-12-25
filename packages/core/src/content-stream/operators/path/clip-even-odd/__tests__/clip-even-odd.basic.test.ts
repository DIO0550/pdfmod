import { assert, expect, test } from "vitest";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import { none, type Option, some } from "../../../../../utils/option/index";
import {
  ClippingRule,
  CurrentPath,
  GraphicsState,
  GraphicsStateStack,
} from "../../../../graphics-state/index";
import { PathSegment } from "../../../../graphics-state/path-segment";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { clipEvenOddHandler } from "../index";

const real = (value: number): PdfObject => ({ type: "real", value });

const buildContext = (
  pendingClip: Option<ClippingRule> = none,
  segments: PathSegment[] = [],
  operands: PdfObject[] = [],
): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const initial = GraphicsState.create();
  let path = initial.currentPath;
  for (const segment of segments) {
    path = CurrentPath.append(path, segment);
  }
  const state = GraphicsState.update(initial, {
    pendingClip,
    currentPath: path,
  });
  return {
    operandStack,
    graphicsStateStack: GraphicsStateStack.replaceCurrent(
      GraphicsStateStack.create(),
      state,
    ),
    markedContentStack: MarkedContentStack.create(),
  };
};

test("W* は pendingClip を even-odd 規則に設定する", () => {
  const start = { x: 100, y: 100 } as const;
  const line = { x: 200, y: 200 } as const;

  const context = buildContext(none, [
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  expect(
    GraphicsStateStack.current(result.value.graphicsStateStack).pendingClip,
  ).toEqual(some(ClippingRule.evenOdd()));
});

test("W* は currentPath を変更しない", () => {
  const start = { x: 100, y: 100 } as const;
  const line = { x: 200, y: 200 } as const;

  const context = buildContext(none, [
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  expect(
    GraphicsStateStack.current(result.value.graphicsStateStack).currentPath
      .segments,
  ).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);
});

test("W* は operandStack を同一参照のまま返す", () => {
  const context = buildContext(none, [PathSegment.moveTo(0, 0)], [real(1)]);

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  expect(result.value.operandStack).toBe(context.operandStack);
});

test("current path が空でも W* は pendingClip を設定する", () => {
  const context = buildContext();

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  expect(
    GraphicsStateStack.current(result.value.graphicsStateStack).pendingClip,
  ).toEqual(some(ClippingRule.evenOdd()));
});

test("pendingClip が既に nonzero でも W* は even-odd で上書きする", () => {
  const context = buildContext(some(ClippingRule.nonzero()), [
    PathSegment.moveTo(0, 0),
  ]);

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  expect(
    GraphicsStateStack.current(result.value.graphicsStateStack).pendingClip,
  ).toEqual(some(ClippingRule.evenOdd()));
});

test("W* は入力の graphicsStateStack を mutate しない", () => {
  const context = buildContext(none, [PathSegment.moveTo(0, 0)]);

  clipEvenOddHandler(context);

  expect(
    GraphicsStateStack.current(context.graphicsStateStack).pendingClip.some,
  ).toBe(false);
});

test("W* は pendingClip 以外の graphics state を変更しない", () => {
  const context = buildContext(none, [PathSegment.moveTo(0, 0)]);
  const before = GraphicsStateStack.current(context.graphicsStateStack);

  const result = clipEvenOddHandler(context);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.ctm).toEqual(before.ctm);
  expect(after.lineWidth).toBe(before.lineWidth);
  expect(after.lineCap).toBe(before.lineCap);
  expect(after.lineJoin).toBe(before.lineJoin);
  expect(after.miterLimit).toBe(before.miterLimit);
  expect(after.dashPattern).toEqual(before.dashPattern);
  expect(after.strokeColor).toEqual(before.strokeColor);
  expect(after.fillColor).toEqual(before.fillColor);
  expect(after.strokeColorSpace).toBe(before.strokeColorSpace);
  expect(after.fillColorSpace).toBe(before.fillColorSpace);
  expect(after.textState).toEqual(before.textState);
  expect(after.textObject).toEqual(before.textObject);
  expect(after.renderingIntent).toBe(before.renderingIntent);
  expect(after.flatness).toBe(before.flatness);
});
