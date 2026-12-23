import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import type {
  LexicalToken,
  TokenInlineImage,
  TokenInlineImageDictEntry,
} from "../../../../pdf/index";
import { TokenType } from "../../../../pdf/index";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { GraphicsStateStack } from "../../../graphics-state/index";
import { MarkedContentStack } from "../../../marked-content/stack";
import { OperandStack } from "../../../operand-stack/index";
import type { OperatorHandlerContext } from "../../../operator-registry/index";
import type { InlineImageDict } from "../../inline-image-dict/index";
import { inlineImageHandler } from "../index";

const inlineImageOffset = 42;

const buildEntry = (
  key: string,
  valueToken: LexicalToken,
): TokenInlineImageDictEntry => ({
  key: { type: TokenType.Name, value: key, offset: ByteOffset.of(0) },
  value: [valueToken],
});

const integerToken = (value: number): LexicalToken => ({
  type: TokenType.Integer,
  value,
  offset: ByteOffset.of(0),
});

const nameToken = (value: string): LexicalToken => ({
  type: TokenType.Name,
  value,
  offset: ByteOffset.of(0),
});

const buildInlineImageToken = (
  entries: InlineImageDict,
  data: Uint8Array = new Uint8Array([]),
): TokenInlineImage => ({
  type: TokenType.InlineImage,
  dict: entries,
  data,
  offset: ByteOffset.of(inlineImageOffset),
});

const buildContext = (): OperatorHandlerContext => ({
  operandStack: OperandStack.create(),
  graphicsStateStack: GraphicsStateStack.create(),
  markedContentStack: MarkedContentStack.create(),
});

test("完全名のみで揃った dict を受理する", () => {
  const integerValue = 8;

  // Width / Height / BitsPerComponent / ColorSpace の 4 必須キーが完全名で揃っていれば成功する
  const token = buildInlineImageToken([
    buildEntry("Width", integerToken(1)),
    buildEntry("Height", integerToken(1)),
    buildEntry("BitsPerComponent", integerToken(integerValue)),
    buildEntry("ColorSpace", nameToken("DeviceGray")),
  ]);
  const context = buildContext();

  const result = inlineImageHandler(context, token);

  assert(result.ok);
  expect(result.value.operandStack).toBe(context.operandStack);
  expect(result.value.graphicsStateStack).toBe(context.graphicsStateStack);
});

test("略号のみで揃った dict を受理する（W / H / BPC / CS）", () => {
  const integerValue = 8;

  // PDF §8.9.5.1 Table 89 の略号も InlineImageDict.normalize が完全名へ展開して通る
  const token = buildInlineImageToken([
    buildEntry("W", integerToken(1)),
    buildEntry("H", integerToken(1)),
    buildEntry("BPC", integerToken(integerValue)),
    buildEntry("CS", nameToken("G")),
  ]);
  const context = buildContext();

  const result = inlineImageHandler(context, token);

  assert(result.ok);
  expect(result.value.operandStack).toBe(context.operandStack);
});

test("data が空 Uint8Array でも成功する", () => {
  const integerValue = 8;

  // 本フェーズは data の中身を見ないため、長さ 0 でも検査は通る
  const token = buildInlineImageToken(
    [
      buildEntry("Width", integerToken(1)),
      buildEntry("Height", integerToken(1)),
      buildEntry("BitsPerComponent", integerToken(integerValue)),
      buildEntry("ColorSpace", nameToken("DeviceGray")),
    ],
    new Uint8Array([]),
  );
  const context = buildContext();

  const result = inlineImageHandler(context, token);

  assert(result.ok);
});

test("data が非空 Uint8Array でも成功する（中身は読まない）", () => {
  const integerValue = 8;

  // zlib magic header のようなバイト列を渡しても decode せず素通しする
  const token = buildInlineImageToken(
    [
      buildEntry("Width", integerToken(1)),
      buildEntry("Height", integerToken(1)),
      buildEntry("BitsPerComponent", integerToken(integerValue)),
      buildEntry("ColorSpace", nameToken("DeviceGray")),
    ],
    readHexFixture("789c00010203"),
  );
  const context = buildContext();

  const result = inlineImageHandler(context, token);

  assert(result.ok);
});

test("成功時に operand stack と graphics state stack の参照を保持する", () => {
  const integerValue = 8;

  // InlineImage は operand を取らず graphics state も更新しないため、
  // operand stack の depth と graphics state stack の current 参照がともに不変であることを 1 件で pin down
  const context = buildContext();
  OperandStack.push(context.operandStack, { type: "integer", value: 99 });
  const beforeDepth = OperandStack.depth(context.operandStack);
  const beforeCurrent = GraphicsStateStack.current(context.graphicsStateStack);

  const token = buildInlineImageToken([
    buildEntry("Width", integerToken(1)),
    buildEntry("Height", integerToken(1)),
    buildEntry("BitsPerComponent", integerToken(integerValue)),
    buildEntry("ColorSpace", nameToken("DeviceGray")),
  ]);
  const result = inlineImageHandler(context, token);

  assert(result.ok);
  expect(OperandStack.depth(result.value.operandStack)).toBe(beforeDepth);
  expect(GraphicsStateStack.current(result.value.graphicsStateStack)).toBe(
    beforeCurrent,
  );
});

test("Width キーが存在し value が空配列でも成功する（本フェーズはキー存在のみ検査）", () => {
  const integerValue = 8;

  // 値配列の中身（型 / 値域）は後続フェーズの責務で、handler は空配列を許容する
  const token = buildInlineImageToken([
    {
      key: { type: TokenType.Name, value: "Width", offset: ByteOffset.of(0) },
      value: [],
    },
    buildEntry("Height", integerToken(1)),
    buildEntry("BitsPerComponent", integerToken(integerValue)),
    buildEntry("ColorSpace", nameToken("DeviceGray")),
  ]);
  const context = buildContext();

  const result = inlineImageHandler(context, token);

  assert(result.ok);
});
