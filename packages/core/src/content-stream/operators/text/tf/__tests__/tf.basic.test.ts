import { assert, expect, test } from "vitest";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import { GraphicsStateStack } from "../../../../graphics-state/index";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { tfHandler } from "../index";

const negativeFontSize = -1.5;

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

test("/F1 12 Tf で fontName=some('F1'), fontSize=12 に更新される", () => {
  const expectedFontSize = 12;

  const ctx = buildContext([
    { type: "name", value: "F1" },
    { type: "integer", value: 12 },
  ]);

  const result = tfHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  assert(current.textState.fontName.some);
  expect(current.textState.fontName.value).toBe("F1");
  expect(current.textState.fontSize).toBe(expectedFontSize);
});

test("size が real(10.5) でも fontName=some('F2'), fontSize=10.5 に更新される", () => {
  const expectedFontSize = 10.5;

  const ctx = buildContext([
    { type: "name", value: "F2" },
    { type: "real", value: 10.5 },
  ]);

  const result = tfHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  assert(current.textState.fontName.some);
  expect(current.textState.fontName.value).toBe("F2");
  expect(current.textState.fontSize).toBe(expectedFontSize);
});

test("font 値が空文字でも fontName=some('') に更新される", () => {
  const ctx = buildContext([
    { type: "name", value: "" },
    { type: "integer", value: 12 },
  ]);

  const result = tfHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  assert(current.textState.fontName.some);
  expect(current.textState.fontName.value).toBe("");
});

test("fontName/fontSize 更新後も textState の他フィールドは不変", () => {
  const ctx = buildContext([
    { type: "name", value: "F1" },
    { type: "integer", value: 12 },
  ]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack).textState;

  const result = tfHandler(ctx);

  assert(result.ok);
  const after = GraphicsStateStack.current(
    result.value.graphicsStateStack,
  ).textState;
  expect(after.charSpace).toBe(before.charSpace);
  expect(after.wordSpace).toBe(before.wordSpace);
  expect(after.horizontalScaling).toBe(before.horizontalScaling);
  expect(after.leading).toBe(before.leading);
  expect(after.renderingMode).toBe(before.renderingMode);
  expect(after.rise).toBe(before.rise);
});

test("成功時に operand が 2 個とも消費され depth が 0 になる", () => {
  const ctx = buildContext([
    { type: "name", value: "F1" },
    { type: "integer", value: 12 },
  ]);

  const result = tfHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(0);
});

test("余剰 operand は残り、Tf は末尾 2 個のみ消費する", () => {
  const surplus: PdfObject = { type: "integer", value: 99 };
  const ctx = buildContext([
    surplus,
    { type: "name", value: "F1" },
    { type: "integer", value: 12 },
  ]);

  const result = tfHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(1);
  const top = OperandStack.peek(result.value.operandStack);
  assert(top.some);
  expect(top.value).toEqual(surplus);
});

test.each<[string, PdfObject, number]>([
  ["0", { type: "integer", value: 0 }, 0],
  ["負値", { type: "real", value: -1.5 }, negativeFontSize],
  ["NaN", { type: "real", value: Number.NaN }, Number.NaN],
  [
    "Infinity",
    { type: "real", value: Number.POSITIVE_INFINITY },
    Number.POSITIVE_INFINITY,
  ],
])("境界値 '%s' の fontSize も値域検証せず textState.fontSize に格納する", (_label, sizeOperand, expected) => {
  const ctx = buildContext([{ type: "name", value: "F1" }, sizeOperand]);
  const result = tfHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.textState.fontSize).toBe(expected);
});
