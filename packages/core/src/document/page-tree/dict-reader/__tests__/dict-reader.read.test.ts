import { expect, test } from "vitest";
import { boxCoordinates } from "../../../../__tests__/geometry/index";
import { GenerationNumber } from "../../../../pdf/types/generation-number/index";
import { ObjectNumber } from "../../../../pdf/types/object-number/index";
import type { PdfValue } from "../../../../pdf/types/pdf-types/index";
import { none, some } from "../../../../utils/option/index";
import { DictReader } from "../../dict-reader";
import { indirectRefValue } from "../../page-tree-walker/__tests__/page-tree-walker.test.helpers";

const integerArray = (values: number[]): PdfValue => ({
  type: "array",
  elements: values.map((v) => ({ type: "integer", value: v })),
});

test("DictReader.box は値が undefined（キー不在相当）のとき None を返す", () => {
  expect(DictReader.box(undefined)).toEqual({ some: false });
});

test("DictReader.box は値が非配列のとき None を返す", () => {
  expect(DictReader.box({ type: "integer", value: 0 })).toEqual({
    some: false,
  });
});

test("DictReader.box は要素数が 4 でないとき None を返す", () => {
  const rightEdge = 100;

  expect(DictReader.box(integerArray([0, 0, rightEdge]))).toEqual({
    some: false,
  });
});

test("DictReader.box は要素に非数値が混入するとき None を返す", () => {
  expect(
    DictReader.box({
      type: "array",
      elements: [
        { type: "integer", value: 0 },
        { type: "integer", value: 0 },
        { type: "name", value: "Foo" },
        { type: "integer", value: 100 },
      ],
    }),
  ).toEqual({ some: false });
});

test("DictReader.box は要素が indirect-ref のまま残った配列のとき None を返す", () => {
  const objectNumber = 99;

  expect(
    DictReader.box({
      type: "array",
      elements: [
        { type: "integer", value: 0 },
        { type: "integer", value: 0 },
        indirectRefValue(objectNumber, 0),
        { type: "integer", value: 792 },
      ],
    }),
  ).toEqual({ some: false });
});

test("DictReader.box は integer 4 要素のとき Some を返す", () => {
  expect(
    DictReader.box(integerArray(boxCoordinates({ x2: 612, y2: 792 }))),
  ).toEqual({
    some: true,
    value: boxCoordinates({ x2: 612, y2: 792 }),
  });
});

test("DictReader.box は real 混在 4 要素のとき Some を返す", () => {
  expect(
    DictReader.box({
      type: "array",
      elements: [
        { type: "integer", value: 0 },
        { type: "real", value: 0.5 },
        { type: "real", value: 612.25 },
        { type: "integer", value: 792 },
      ],
    }),
  ).toEqual({
    some: true,
    value: boxCoordinates({ y1: 0.5, x2: 612.25, y2: 792 }),
  });
});

test("DictReader.box は対角逆順 [612 792 0 0] のとき [0, 0, 612, 792] に正規化して Some を返す", () => {
  expect(
    DictReader.box(
      integerArray(boxCoordinates({ x1: 612, y1: 792, x2: 0, y2: 0 })),
    ),
  ).toEqual({
    some: true,
    value: boxCoordinates({ x2: 612, y2: 792 }),
  });
});

test("DictReader.box は退化矩形 [10 10 10 10] のとき None にせず Some を返す", () => {
  expect(
    DictReader.box(
      integerArray(boxCoordinates({ x1: 10, y1: 10, x2: 10, y2: 10 })),
    ),
  ).toEqual({
    some: true,
    value: boxCoordinates({ x1: 10, y1: 10, x2: 10, y2: 10 }),
  });
});

test("DictReader.rotate は値が undefined（キー不在相当）で None を返す", () => {
  expect(DictReader.rotate(undefined)).toEqual({ some: false });
});

test("DictReader.rotate は名前のとき None を返す", () => {
  expect(DictReader.rotate({ type: "name", value: "Foo" })).toEqual({
    some: false,
  });
});

test("DictReader.rotate は文字列のとき None を返す", () => {
  expect(
    DictReader.rotate({
      type: "string",
      value: new TextEncoder().encode("A"),
      encoding: "literal",
    }),
  ).toEqual({ some: false });
});

test("DictReader.rotate は boolean のとき None を返す", () => {
  expect(DictReader.rotate({ type: "boolean", value: true })).toEqual({
    some: false,
  });
});

test("DictReader.rotate は indirect-ref のまま残った値で None を返す", () => {
  const objectNumber = 99;

  expect(DictReader.rotate(indirectRefValue(objectNumber, 0))).toEqual({
    some: false,
  });
});

test("DictReader.rotate は integer 90 で Some(90) を返す", () => {
  expect(DictReader.rotate({ type: "integer", value: 90 })).toEqual({
    some: true,
    value: 90,
  });
});

test("DictReader.rotate は real 45.5 で Some(45.5) を返す", () => {
  expect(DictReader.rotate({ type: "real", value: 45.5 })).toEqual({
    some: true,
    value: 45.5,
  });
});

test("DictReader.userUnit はキー不在で 1.0 を返す", () => {
  expect(DictReader.userUnit(new Map<string, PdfValue>())).toBe(1.0);
});

test("DictReader.userUnit は 0 で 1.0 を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["UserUnit", { type: "real", value: 0 }],
  ]);
  expect(DictReader.userUnit(entries)).toBe(1.0);
});

test("DictReader.userUnit は負数で 1.0 を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["UserUnit", { type: "real", value: -2 }],
  ]);
  expect(DictReader.userUnit(entries)).toBe(1.0);
});

test("DictReader.userUnit は Infinity で 1.0 を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["UserUnit", { type: "real", value: Number.POSITIVE_INFINITY }],
  ]);
  expect(DictReader.userUnit(entries)).toBe(1.0);
});

test("DictReader.userUnit は 2.5 で 2.5 を返す", () => {
  const expectedUserUnit = 2.5;

  const entries = new Map<string, PdfValue>([
    ["UserUnit", { type: "real", value: 2.5 }],
  ]);
  expect(DictReader.userUnit(entries)).toBe(expectedUserUnit);
});

test("DictReader.contents はキー不在で none を返す", () => {
  expect(DictReader.contents(new Map<string, PdfValue>())).toEqual(none);
});

test("DictReader.contents は単一 indirect-ref 正常で some(IndirectRef) を返す", () => {
  const objectNumber = 5;

  const entries = new Map<string, PdfValue>([
    ["Contents", indirectRefValue(objectNumber, 0)],
  ]);
  expect(DictReader.contents(entries)).toEqual(
    some({
      objectNumber: ObjectNumber.of(objectNumber),
      generationNumber: GenerationNumber.of(0),
    }),
  );
});

test("DictReader.contents は単一 indirect-ref 不正 objectNumber で none を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["Contents", indirectRefValue(0, 0)],
  ]);
  expect(DictReader.contents(entries)).toEqual(none);
});

test("DictReader.contents は配列（正常 ref のみ）で some(IndirectRef 配列) を返す", () => {
  const entries = new Map<string, PdfValue>([
    [
      "Contents",
      {
        type: "array",
        elements: [indirectRefValue(1, 0), indirectRefValue(2, 0)],
      },
    ],
  ]);
  expect(DictReader.contents(entries)).toEqual(
    some([
      {
        objectNumber: ObjectNumber.of(1),
        generationNumber: GenerationNumber.of(0),
      },
      {
        objectNumber: ObjectNumber.of(2),
        generationNumber: GenerationNumber.of(0),
      },
    ]),
  );
});

test("DictReader.contents は配列（不正 ref 混入）で正常分のみの some(配列) を返す", () => {
  const objectNumber = 3;

  const entries = new Map<string, PdfValue>([
    [
      "Contents",
      {
        type: "array",
        elements: [
          indirectRefValue(1, 0),
          indirectRefValue(0, 0),
          indirectRefValue(objectNumber, 0),
        ],
      },
    ],
  ]);
  expect(DictReader.contents(entries)).toEqual(
    some([
      {
        objectNumber: ObjectNumber.of(1),
        generationNumber: GenerationNumber.of(0),
      },
      {
        objectNumber: ObjectNumber.of(objectNumber),
        generationNumber: GenerationNumber.of(0),
      },
    ]),
  );
});

test("DictReader.contents は配列（非 ref 要素混入）で正常 ref のみの some(配列) を返す", () => {
  const objectNumber = 7;
  const objectNumber2 = 8;

  const entries = new Map<string, PdfValue>([
    [
      "Contents",
      {
        type: "array",
        elements: [
          indirectRefValue(objectNumber, 0),
          { type: "integer", value: 100 },
          indirectRefValue(objectNumber2, 0),
        ],
      },
    ],
  ]);
  expect(DictReader.contents(entries)).toEqual(
    some([
      {
        objectNumber: ObjectNumber.of(objectNumber),
        generationNumber: GenerationNumber.of(0),
      },
      {
        objectNumber: ObjectNumber.of(objectNumber2),
        generationNumber: GenerationNumber.of(0),
      },
    ]),
  );
});

test("DictReader.contents は配列（有効 ref なし）で none ではなく some(空配列) を返す", () => {
  const entries = new Map<string, PdfValue>([
    [
      "Contents",
      {
        type: "array",
        elements: [indirectRefValue(0, 0), { type: "integer", value: 1 }],
      },
    ],
  ]);
  expect(DictReader.contents(entries)).toEqual(some([]));
});

test("DictReader.contents は非配列・非 ref で none を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["Contents", { type: "integer", value: 100 }],
  ]);
  expect(DictReader.contents(entries)).toEqual(none);
});

test("DictReader.annots はキー不在で none を返す", () => {
  expect(DictReader.annots(new Map<string, PdfValue>())).toEqual(none);
});

test("DictReader.annots は非配列で none を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["Annots", { type: "integer", value: 1 }],
  ]);
  expect(DictReader.annots(entries)).toEqual(none);
});

test("DictReader.annots は空配列で some(空配列) を返す", () => {
  const entries = new Map<string, PdfValue>([
    ["Annots", { type: "array", elements: [] }],
  ]);
  expect(DictReader.annots(entries)).toEqual(some([]));
});

test("DictReader.annots は要素付き配列で some(複製された配列) を返す", () => {
  const elements: PdfValue[] = [
    { type: "integer", value: 1 },
    { type: "integer", value: 2 },
  ];
  const entries = new Map<string, PdfValue>([
    ["Annots", { type: "array", elements }],
  ]);
  const got = DictReader.annots(entries);
  expect(got).toEqual(some(elements));
  // 複製であることの検証は Some の中身に対して掛け直す
  expect(got.some && got.value).not.toBe(elements);
});
