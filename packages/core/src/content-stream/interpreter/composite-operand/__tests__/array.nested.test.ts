import { assert, expect, test } from "vitest";
import type {
  ContentStreamToken,
  TokenArrayBegin,
} from "../../../../pdf/index";
import { TokenType } from "../../../../pdf/index";
import { ContentStreamTokenizer } from "../../../tokenizer/index";
import { readArrayOperand } from "../index";

const encode = (s: string): Uint8Array => new TextEncoder().encode(s);

function setupAfterArrayBegin(stream: string): {
  tokenizer: ContentStreamTokenizer;
  openToken: TokenArrayBegin;
} {
  const tokenizer = new ContentStreamTokenizer(encode(stream));
  const result = tokenizer.nextToken();
  assert(result.ok);
  const token: ContentStreamToken = result.value;
  assert(token.type === TokenType.ArrayBegin);
  return { tokenizer, openToken: token };
}

test("`[[1 2]]` を読み取り elements[0] が integer 2 要素の PdfArray となる", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[[1 2]]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [
      {
        type: "array",
        elements: [
          { type: "integer", value: 1 },
          { type: "integer", value: 2 },
        ],
      },
    ],
  });
});

test("`[[1 2] [3 4]]` を読み取り PdfArray を 2 件含む PdfArray を返す", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[[1 2] [3 4]]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [
      {
        type: "array",
        elements: [
          { type: "integer", value: 1 },
          { type: "integer", value: 2 },
        ],
      },
      {
        type: "array",
        elements: [
          { type: "integer", value: 3 },
          { type: "integer", value: 4 },
        ],
      },
    ],
  });
});

test("`[[[1]]]` を読み取り 3 段にネストした PdfArray 構造を返す", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[[[1]]]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [
      {
        type: "array",
        elements: [
          {
            type: "array",
            elements: [{ type: "integer", value: 1 }],
          },
        ],
      },
    ],
  });
});

test("`[1 [2 3] 4]` を読み取り integer・ネスト PdfArray・integer の順を保つ", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[1 [2 3] 4]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [
      { type: "integer", value: 1 },
      {
        type: "array",
        elements: [
          { type: "integer", value: 2 },
          { type: "integer", value: 3 },
        ],
      },
      { type: "integer", value: 4 },
    ],
  });
});

test("`[[]]` を読み取り elements[0] が空 PdfArray となる", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[[]]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [{ type: "array", elements: [] }],
  });
});

test("`[<</K /V>>]` を読み取り 配列要素として PdfDictionary を受理する (array→dict 経路)", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[<</K /V>>]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  expect(result.value).toEqual({
    type: "array",
    elements: [
      {
        type: "dictionary",
        entries: new Map([["K", { type: "name", value: "V" }]]),
      },
    ],
  });
});

test("`[1 <</K (x)>> 2]` を読み取り primitive と PdfDictionary の混在を受理する", () => {
  const { tokenizer, openToken } = setupAfterArrayBegin("[1 <</K (x)>> 2]");

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);
  const encoded = new TextEncoder().encode("x");
  expect(result.value).toEqual({
    type: "array",
    elements: [
      { type: "integer", value: 1 },
      {
        type: "dictionary",
        entries: new Map([
          ["K", { type: "string", value: encoded, encoding: "literal" }],
        ]),
      },
      { type: "integer", value: 2 },
    ],
  });
});

test("ネスト深さ 100 の配列を読み取り成功する (MAX_NESTING_DEPTH 直下)", () => {
  const repeatCount = 100;
  const iterationCount = 100;

  const opens = "[".repeat(repeatCount);
  const closes = "]".repeat(repeatCount);
  const stream = `${opens}1${closes}`;
  const { tokenizer, openToken } = setupAfterArrayBegin(stream);

  const result = readArrayOperand(tokenizer, openToken);

  assert(result.ok);

  let level: unknown = result.value;
  for (let i = 0; i < iterationCount; i++) {
    assert(typeof level === "object" && level !== null);
    const arr = level as { type: string; elements: unknown[] };
    expect(arr.type).toBe("array");
    expect(arr.elements.length).toBe(1);
    level = arr.elements[0];
  }
  expect(level).toEqual({ type: "integer", value: 1 });
});
