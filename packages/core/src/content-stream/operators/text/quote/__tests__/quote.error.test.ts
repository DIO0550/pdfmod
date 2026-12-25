import { assert, expect, test } from "vitest";
import { matrixElements } from "../../../../../__tests__/geometry/index";
import type { PdfObject } from "../../../../../pdf/types/pdf-types/index";
import {
  GraphicsState,
  GraphicsStateStack,
  Matrix,
  TextObject,
  TextState,
} from "../../../../graphics-state/index";
import { MarkedContentStack } from "../../../../marked-content/stack";
import { OperandStack } from "../../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../../operator-registry/index";
import { quoteHandler } from "../index";

const operandCharSpace = 1.5;
const capitalA = 0x41;

// active=true / leading 任意 の context を組み立てる。
const buildActiveContext = (
  operands: PdfObject[],
  leading: number = 0,
): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  for (const operand of operands) {
    OperandStack.push(operandStack, operand);
  }
  const activeState = GraphicsState.update(GraphicsState.create(), {
    textObject: TextObject.begin(),
    textState: TextState.update(TextState.create(), { leading }),
  });
  const graphicsStateStack = GraphicsStateStack.replaceCurrent(
    GraphicsStateStack.create(),
    activeState,
  );
  return {
    operandStack,
    graphicsStateStack,
    markedContentStack: MarkedContentStack.create(),
  };
};

// active=false (BT 未発行) の context を組み立てる。
const buildInactiveContext = (
  operands: PdfObject[] = [],
): OperatorHandlerContext => {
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

// inactive かつ非 identity の matrix / 非 default の leading を持つ context。
// ガードを通らず translateLine が誤って呼ばれた場合に matrix が変化することを検出するための fixture。
const NON_IDENTITY_MATRIX = Matrix.create(
  ...matrixElements({ a: 2, d: 2, tx: 10, ty: 20 }),
);
const buildInactiveNonIdentityContext = (): OperatorHandlerContext => {
  const operandStack = OperandStack.create();
  const inactiveNonIdentity = {
    active: false,
    textMatrix: NON_IDENTITY_MATRIX,
    textLineMatrix: NON_IDENTITY_MATRIX,
  } as unknown as TextObject;
  const state = GraphicsState.update(GraphicsState.create(), {
    textObject: inactiveNonIdentity,
    textState: TextState.update(TextState.create(), { leading: 14 }),
  });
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

const literalString = (bytes: number[]): PdfObject => ({
  type: "string",
  value: new Uint8Array(bytes),
  encoding: "literal",
});

const int = (value: number): PdfObject => ({ type: "integer", value });
const real = (value: number): PdfObject => ({ type: "real", value });

test('inactive な state で " を実行すると OPERATOR_ILLEGAL_STATE を返す', () => {
  const capitalH = 0x48;

  // BT/ET の外（textObject 非 active）で " が出現したとき illegal state として失敗すること
  const context = buildInactiveContext([
    int(2),
    int(1),
    literalString([capitalH]),
  ]);

  const result = quoteHandler(context);

  assert(!result.ok);
  expect(result.error.code).toBe("OPERATOR_ILLEGAL_STATE");
});

test('inactive で " を実行したときエラーの operatorName が " である', () => {
  const capitalH = 0x48;

  // エラーに反映される operator 名が PDF 表記の '"' であること
  const context = buildInactiveContext([
    int(2),
    int(1),
    literalString([capitalH]),
  ]);

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_ILLEGAL_STATE");
  expect(result.error.operatorName).toBe('"');
});

test('inactive で " を実行したときエラーの message が BT/ET 外を示す', () => {
  const capitalH = 0x48;

  // ユーザー向けに BT/ET 外であることを説明する固定メッセージを返すこと
  const context = buildInactiveContext([
    int(2),
    int(1),
    literalString([capitalH]),
  ]);

  const result = quoteHandler(context);

  assert(!result.ok);
  expect(result.error.message).toBe(
    '": text object is not active (" must appear within BT/ET)',
  );
});

test("illegal state 時、operand stack は pop されず内容が保持される", () => {
  const capitalH = 0x48;
  const expectedDepth = 3;

  // active 検査は pop の前に置くため operand stack が一切触られないこと
  const aw = int(2);
  const ac = int(1);
  const stringOperand = literalString([capitalH]);
  const context = buildInactiveContext([aw, ac, stringOperand]);

  const result = quoteHandler(context);

  assert(!result.ok);
  expect(OperandStack.depth(context.operandStack)).toBe(expectedDepth);
});

test("illegal state 時、graphics state stack は差し替えられず current が変更されない", () => {
  const expectedLeading = 14;

  // ガードの early-return により replaceCurrent が呼ばれず、非 identity の matrix と
  // 非 default の textState（leading=14）がそのまま保持されること
  const context = buildInactiveNonIdentityContext();
  const stackBefore = context.graphicsStateStack;

  const result = quoteHandler(context);

  assert(!result.ok);
  expect(context.graphicsStateStack).toBe(stackBefore);
  const current = GraphicsStateStack.current(context.graphicsStateStack);
  expect(current.textObject.textMatrix).toEqual(NON_IDENTITY_MATRIX);
  expect(current.textObject.textLineMatrix).toEqual(NON_IDENTITY_MATRIX);
  expect(current.textState.leading).toBe(expectedLeading);
  expect(TextObject.isActive(current.textObject)).toBe(false);
});

test("active かつ operand が 0 個のとき OPERAND_MISSING(actual=0) を返す", () => {
  const leading = 14;
  const requiredOperands = 3;

  // active 検査を通過した後の string pop で空が検出されエラーになること
  const context = buildActiveContext([], leading);

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.operatorName).toBe('"');
  expect(result.error.required).toBe(requiredOperands);
  expect(result.error.actual).toBe(0);
  expect(result.error.message).toBe(
    `Operator '"' requires 3 operand(s), got 0`,
  );
});

test("active かつ operand が 1 個（string のみ正しい）のとき OPERAND_MISSING(actual=1)", () => {
  const capitalH = 0x48;
  const leading = 14;
  const requiredOperands = 3;

  // string pop は成功、ac pop で空が検出されること
  const context = buildActiveContext([literalString([capitalH])], leading);

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.required).toBe(requiredOperands);
  expect(result.error.actual).toBe(1);
  expect(result.error.message).toBe(
    `Operator '"' requires 3 operand(s), got 1`,
  );
});

test("active かつ operand が 2 個（string + ac 正しい）のとき OPERAND_MISSING(actual=2)", () => {
  const capitalH = 0x48;
  const leading = 14;
  const requiredOperands = 3;

  // string と ac の pop は成功、aw pop で空が検出されること
  const context = buildActiveContext(
    [int(1), literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_MISSING");
  expect(result.error.required).toBe(requiredOperands);
  expect(result.error.actual).toBe(2);
  expect(result.error.message).toBe(
    `Operator '"' requires 3 operand(s), got 2`,
  );
});

test("OPERAND_MISSING 時、graphics state stack の current は変化しない", () => {
  const leading = 14;

  // pop 失敗で early-return するため replaceCurrent が呼ばれず current 内部参照が維持されること
  const context = buildActiveContext([], leading);
  const currentBefore = GraphicsStateStack.current(context.graphicsStateStack);

  const result = quoteHandler(context);

  assert(!result.ok);
  const currentAfter = GraphicsStateStack.current(context.graphicsStateStack);
  expect(currentAfter.textObject).toBe(currentBefore.textObject);
  expect(currentAfter.textState).toBe(currentBefore.textState);
});

test('active で string operand が非 string（integer）のとき TYPE_MISMATCH(expected="string")', () => {
  const operands = { wordSpace: 1, charSpace: 99 } as const;
  const leading = 14;

  // string 型検査ブロックが先に発火すること（pop 順 string→ac→aw）
  const context = buildActiveContext(
    [int(2), int(operands.wordSpace), int(operands.charSpace)],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.operatorName).toBe('"');
  expect(result.error.expected).toBe("string");
  expect(result.error.actual).toBe("integer");
  expect(result.error.message).toBe(
    `Operator '"' expected string operand, got integer`,
  );
});

test('active で ac が非 numeric（name）のとき TYPE_MISMATCH(expected="number")', () => {
  const capitalH = 0x48;
  const leading = 14;

  // string 型検査を通った後、ac 型検査で発火すること
  const context = buildActiveContext(
    [int(2), { type: "name", value: "F1" }, literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe("name");
  expect(result.error.message).toBe(
    `Operator '"' expected number operand, got name`,
  );
});

test('active で aw が非 numeric（boolean）のとき TYPE_MISMATCH(expected="number")', () => {
  const capitalH = 0x48;
  const leading = 14;

  // string と ac の型検査を通った後、aw 型検査で発火すること
  const context = buildActiveContext(
    [{ type: "boolean", value: true }, int(1), literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe("boolean");
  expect(result.error.message).toBe(
    `Operator '"' expected number operand, got boolean`,
  );
});

const NON_STRING_OPERANDS: ReadonlyArray<readonly [string, PdfObject]> = [
  ["integer", int(1)],
  ["real", real(operandCharSpace)],
  ["name", { type: "name", value: "F1" }],
  ["boolean", { type: "boolean", value: true }],
  ["null", { type: "null" }],
  ["array", { type: "array", elements: [] }],
  ["dictionary", { type: "dictionary", entries: new Map() }],
  [
    "indirect-ref",
    { type: "indirect-ref", objectNumber: 1, generationNumber: 0 },
  ],
  [
    "stream",
    {
      type: "stream",
      dictionary: { type: "dictionary", entries: new Map() },
      data: new Uint8Array(),
    },
  ],
];

test.each(
  NON_STRING_OPERANDS,
)('active で string 位置に %s が渡ると expected="string" の TYPE_MISMATCH', (typeName, operand) => {
  const leading = 14;

  const context = buildActiveContext([int(2), int(1), operand], leading);

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("string");
  expect(result.error.actual).toBe(typeName);
  expect(result.error.message).toBe(
    `Operator '"' expected string operand, got ${typeName}`,
  );
});

const NON_NUMERIC_OPERANDS: ReadonlyArray<readonly [string, PdfObject]> = [
  ["string", literalString([capitalA])],
  ["name", { type: "name", value: "F1" }],
  ["boolean", { type: "boolean", value: true }],
  ["null", { type: "null" }],
  ["array", { type: "array", elements: [] }],
  ["dictionary", { type: "dictionary", entries: new Map() }],
  [
    "indirect-ref",
    { type: "indirect-ref", objectNumber: 1, generationNumber: 0 },
  ],
  [
    "stream",
    {
      type: "stream",
      dictionary: { type: "dictionary", entries: new Map() },
      data: new Uint8Array(),
    },
  ],
];

test.each(
  NON_NUMERIC_OPERANDS,
)('active で ac 位置に %s が渡ると expected="number" の TYPE_MISMATCH', (typeName, operand) => {
  const capitalH = 0x48;
  const leading = 14;

  const context = buildActiveContext(
    [int(2), operand, literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe(typeName);
  expect(result.error.message).toBe(
    `Operator '"' expected number operand, got ${typeName}`,
  );
});

test.each(
  NON_NUMERIC_OPERANDS,
)('active で aw 位置に %s が渡ると expected="number" の TYPE_MISMATCH', (typeName, operand) => {
  const capitalH = 0x48;
  const leading = 14;

  const context = buildActiveContext(
    [operand, int(1), literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe(typeName);
  expect(result.error.message).toBe(
    `Operator '"' expected number operand, got ${typeName}`,
  );
});

test("TYPE_MISMATCH(string) 時、graphics state stack の current は変化しない", () => {
  const operands = { wordSpace: 1, charSpace: 99 } as const;
  const leading = 14;

  // string 型検査失敗で early-return するため replaceCurrent が呼ばれず維持されること
  const context = buildActiveContext(
    [int(2), int(operands.wordSpace), int(operands.charSpace)],
    leading,
  );
  const currentBefore = GraphicsStateStack.current(context.graphicsStateStack);

  const result = quoteHandler(context);

  assert(!result.ok);
  const currentAfter = GraphicsStateStack.current(context.graphicsStateStack);
  expect(currentAfter.textObject).toBe(currentBefore.textObject);
  expect(currentAfter.textState).toBe(currentBefore.textState);
});

test("検査順序: string mismatch が先に発火し ac/aw は pop されない（残 2 個）", () => {
  const operandCharSpace = 99;
  const leading = 14;

  // string が非 string、ac/aw が numeric の場合、string TYPE_MISMATCH のみで離脱し
  // ac/aw は operand stack に残ること
  const awRemaining = int(2);
  const acRemaining = int(1);
  const context = buildActiveContext(
    [awRemaining, acRemaining, int(operandCharSpace)],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("string");
  // string 1 個だけ pop され、残 2 個が stack に残る
  expect(OperandStack.depth(context.operandStack)).toBe(2);
});

test("検査順序: ac mismatch が先に発火し aw は pop されない（残 1 個）", () => {
  const capitalH = 0x48;
  const leading = 14;

  // string ok + ac 非 numeric + aw 非 numeric の場合、ac TYPE_MISMATCH のみで離脱し
  // aw は operand stack に残ること
  const awRemaining: PdfObject = { type: "boolean", value: true };
  const context = buildActiveContext(
    [awRemaining, { type: "name", value: "F1" }, literalString([capitalH])],
    leading,
  );

  const result = quoteHandler(context);

  assert(!result.ok);
  assert(result.error.code === "OPERATOR_OPERAND_TYPE_MISMATCH");
  expect(result.error.expected).toBe("number");
  expect(result.error.actual).toBe("name");
  // string と ac で 2 個 pop され、aw 1 個が stack に残る
  expect(OperandStack.depth(context.operandStack)).toBe(1);
});
