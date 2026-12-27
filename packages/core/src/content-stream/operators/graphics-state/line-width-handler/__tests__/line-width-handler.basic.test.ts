import { assert, expect, test } from "vitest";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import { GraphicsStateStack } from "../../../../graphics-state/index";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { lineWidthHandler } from "../../line-width-handler";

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

test("integer operand 5 で current lineWidth が 5 に更新される", () => {
  const expectedLineWidth = 5;

  const ctx = buildContext([{ type: "integer", value: 5 }]);

  const result = lineWidthHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.lineWidth).toBe(expectedLineWidth);
});

test("real operand 2.5 で current lineWidth が 2.5 に更新される", () => {
  const expectedLineWidth = 2.5;

  const ctx = buildContext([{ type: "real", value: 2.5 }]);

  const result = lineWidthHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.lineWidth).toBe(expectedLineWidth);
});

test.each([
  {
    label: "0",
    operand: { type: "integer", value: 0 } as PdfObject,
    expected: 0,
  },
  {
    label: "negative",
    operand: { type: "real", value: -1.5 } as PdfObject,
    expected: -1.5,
  },
  {
    label: "NaN",
    operand: { type: "real", value: Number.NaN } as PdfObject,
    expected: Number.NaN,
  },
  {
    label: "Infinity",
    operand: { type: "real", value: Number.POSITIVE_INFINITY } as PdfObject,
    expected: Number.POSITIVE_INFINITY,
  },
])("境界値 $label の operand も handler では検証せずそのまま GraphicsState に格納する", ({
  operand,
  expected,
}) => {
  const ctx = buildContext([operand]);

  const result = lineWidthHandler(ctx);

  assert(result.ok);
  const current = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(current.lineWidth).toBe(expected);
});

test("空 operand stack では OPERATOR_OPERAND_MISSING を返す", () => {
  const ctx = buildContext([]);

  const result = lineWidthHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.operatorName).toBe("w");
  expect(result.error.required).toBe(1);
  expect(result.error.actual).toBe(0);
  expect(result.error.message).toBe(
    "Operator 'w' requires 1 operand(s), got 0",
  );
});

test.each([
  {
    type: "name" as const,
    operand: { type: "name", value: "Foo" } as PdfObject,
  },
  {
    type: "boolean" as const,
    operand: { type: "boolean", value: true } as PdfObject,
  },
])("末尾が $type のとき OPERATOR_OPERAND_TYPE_MISMATCH を返す", ({
  type,
  operand,
}) => {
  const ctx = buildContext([operand]);

  const result = lineWidthHandler(ctx);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.operatorName).toBe("w");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe(type);
  expect(result.error.message).toBe(
    `Operator 'w' expected number operand, got ${type}`,
  );
});

test("operand stack に複数要素がある場合、末尾 1 つだけ pop し残りはそのまま", () => {
  const head: PdfObject = { type: "integer", value: 99 };
  const tail: PdfObject = { type: "integer", value: 7 };
  const ctx = buildContext([head, tail]);

  const result = lineWidthHandler(ctx);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(1);
  const top = OperandStack.peek(result.value.operandStack);
  assert(top.some);
  expect(top.value).toEqual(head);
});

test("lineWidth 更新後も lineCap/lineJoin/ctm/miterLimit は不変", () => {
  const ctx = buildContext([{ type: "integer", value: 3 }]);
  const before = GraphicsStateStack.current(ctx.graphicsStateStack);

  const result = lineWidthHandler(ctx);

  assert(result.ok);
  const after = GraphicsStateStack.current(result.value.graphicsStateStack);
  expect(after.lineCap).toBe(before.lineCap);
  expect(after.lineJoin).toBe(before.lineJoin);
  expect(after.miterLimit).toBe(before.miterLimit);
  expect(after.ctm).toEqual(before.ctm);
});
