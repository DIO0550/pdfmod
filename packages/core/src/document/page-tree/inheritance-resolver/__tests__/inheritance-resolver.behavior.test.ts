import { expect, test } from "vitest";
import { boxCoordinates } from "../../../../__tests__/geometry/index";
import type {
  PdfDictionary,
  PdfValue,
} from "../../../../pdf/types/pdf-types/index";
import { none, some } from "../../../../utils/option/index";
import {
  InheritanceResolver,
  type InheritedAttrs,
} from "../../inheritance-resolver";
import {
  indirectRefValue,
  makePageDict,
  makeRef,
  okDict,
  unwrapErr,
  unwrapOk,
} from "../../page-tree-walker/__tests__/page-tree-walker.test.helpers";

const PAGE_REF = makeRef(2, 0);

const sampleResources = (key: string): PdfDictionary =>
  okDict(new Map<string, PdfValue>([[key, { type: "name", value: "marker" }]]));

test("ページに /MediaBox が直接あれば継承値を無視する", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 100, y2: 100 }),
  });
  const result = InheritanceResolver.resolve(
    pageDict,
    { mediaBox: boxCoordinates({ x2: 999, y2: 999 }) },
    { mediaBox: boxCoordinates({ x2: 100, y2: 100 }) },
    PAGE_REF,
  );
  const outcome = unwrapOk(result);
  expect(outcome.page.mediaBox).toEqual(boxCoordinates({ x2: 100, y2: 100 }));
});

test("ページに /MediaBox がなく継承に存在すれば継承値を使う", () => {
  const pageDict = makePageDict({});
  const result = InheritanceResolver.resolve(
    pageDict,
    { mediaBox: boxCoordinates({ x2: 612, y2: 792 }) },
    {},
    PAGE_REF,
  );
  const outcome = unwrapOk(result);
  expect(outcome.page.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});

test("ページも継承も /MediaBox 未定義なら MEDIABOX_NOT_FOUND を返す", () => {
  const pageDict = makePageDict({});
  const result = InheritanceResolver.resolve(pageDict, {}, {}, PAGE_REF);
  const error = unwrapErr(result);
  expect(error.code).toBe("MEDIABOX_NOT_FOUND");
});

const runRotate = (
  rotate: PdfValue,
  inheritedAttrs: InheritedAttrs,
  leafAttrs: InheritedAttrs,
): ReturnType<typeof InheritanceResolver.resolve> => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    rotate,
  });
  return InheritanceResolver.resolve(
    pageDict,
    { mediaBox: boxCoordinates({ x2: 10, y2: 10 }), ...inheritedAttrs },
    { mediaBox: boxCoordinates({ x2: 10, y2: 10 }), ...leafAttrs },
    PAGE_REF,
  );
};

test("/Rotate が 45 の場合 90 に丸められ INVALID_ROTATE 警告が出る", () => {
  const expectedRotate = 90;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: 45 }, {}, { rotate: 45 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings.some((w) => w.code === "INVALID_ROTATE")).toBe(true);
});

test("/Rotate が 450 の場合 90 に射影され警告なし", () => {
  const expectedRotate = 90;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: 450 }, {}, { rotate: 450 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が 90 の場合 警告なしで 90 を採用する", () => {
  const expectedRotate = 90;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: 90 }, {}, { rotate: 90 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が -90 の場合 270 に正規化され警告なし", () => {
  const expectedRotate = 270;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: -90 }, {}, { rotate: -90 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が -450 の場合 270 に正規化され警告なし", () => {
  const expectedRotate = 270;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: -450 }, {}, { rotate: -450 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate キーが存在しない場合は警告なしで 0", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.rotate).toBe(0);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が文字列（pageLeaf 未設定）なら継承 /Rotate を採用し警告なし", () => {
  const expectedRotate = 90;

  const outcome = unwrapOk(
    runRotate(
      { type: "string", value: new Uint8Array(), encoding: "literal" },
      { rotate: 90 },
      {},
    ),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が null で継承も未設定なら 0・警告なし（無効値の報告は Walker 側）", () => {
  const outcome = unwrapOk(runRotate({ type: "null" }, {}, {}));
  expect(outcome.page.rotate).toBe(0);
  expect(outcome.warnings).toEqual([]);
});

test("/Rotate が 135 なら INVALID_ROTATE + 180", () => {
  const expectedRotate = 180;

  const outcome = unwrapOk(
    runRotate({ type: "integer", value: 135 }, {}, { rotate: 135 }),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings.some((w) => w.code === "INVALID_ROTATE")).toBe(true);
});

test("/Rotate が -45 なら INVALID_ROTATE + 0", () => {
  const outcome = unwrapOk(
    runRotate({ type: "integer", value: -45 }, {}, { rotate: -45 }),
  );
  expect(outcome.page.rotate).toBe(0);
  expect(outcome.warnings.some((w) => w.code === "INVALID_ROTATE")).toBe(true);
});

test("ページ /Rotate キー不在、継承 /Rotate=90 なら警告なしで 90", () => {
  const expectedRotate = 90;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }), rotate: 90 },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.rotate).toBe(expectedRotate);
  expect(outcome.warnings).toEqual([]);
});

test("ページの /MediaBox が無効（pageLeaf 未設定）でも継承値を採用する", () => {
  const pageDict = makePageDict({});
  pageDict.entries.set("MediaBox", {
    type: "string",
    value: new Uint8Array(),
    encoding: "literal",
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 999, y2: 999 }) },
      {},
      PAGE_REF,
    ),
  );
  expect(outcome.page.mediaBox).toEqual(boxCoordinates({ x2: 999, y2: 999 }));
});

test("ページの /CropBox が無効（pageLeaf 未設定）でも継承 CropBox を採用する", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 100, y2: 100 }),
  });
  pageDict.entries.set("CropBox", { type: "integer", value: 42 });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      {
        mediaBox: boxCoordinates({ x2: 100, y2: 100 }),
        cropBox: boxCoordinates({ x1: 10, y1: 10, x2: 90, y2: 90 }),
      },
      { mediaBox: boxCoordinates({ x2: 100, y2: 100 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.cropBox).toEqual(
    boxCoordinates({ x1: 10, y1: 10, x2: 90, y2: 90 }),
  );
});

test("/CropBox 未定義時は MediaBox と同値になる", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 100, y2: 200 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      {},
      { mediaBox: boxCoordinates({ x2: 100, y2: 200 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.cropBox).toEqual(boxCoordinates({ x2: 100, y2: 200 }));
});

test("/CropBox が継承にある場合は継承値を採用", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 100, y2: 100 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      {
        mediaBox: boxCoordinates({ x2: 100, y2: 100 }),
        cropBox: boxCoordinates({ x1: 10, y1: 10, x2: 90, y2: 90 }),
      },
      { mediaBox: boxCoordinates({ x2: 100, y2: 100 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.cropBox).toEqual(
    boxCoordinates({ x1: 10, y1: 10, x2: 90, y2: 90 }),
  );
});

test("Resources-a: ページの /Resources は親を完全シャドウイングする", () => {
  const pageResources = sampleResources("Page");
  const parentResources = sampleResources("Parent");
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    resources: pageResources,
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      {
        mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
        resources: parentResources,
      },
      {
        mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
        resources: pageResources,
      },
      PAGE_REF,
    ),
  );
  expect(outcome.page.resources.dictionary).toBe(pageResources);
});

test("Resources-b: 両方未定義なら空辞書が設定される", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.resources.dictionary.type).toBe("dictionary");
  expect(outcome.page.resources.dictionary.entries.size).toBe(0);
});

test("contents-a: /Contents が単一 indirect-ref のとき some(IndirectRef) として取り出される", () => {
  const objectNumber = 7;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    contents: indirectRefValue(objectNumber, 0),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.contents).toEqual(some(makeRef(objectNumber, 0)));
});

test("contents-b: /Contents が配列のとき some(IndirectRef[])", () => {
  const objectNumber = 7;
  const objectNumber2 = 8;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    contents: {
      type: "array",
      elements: [
        indirectRefValue(objectNumber, 0),
        indirectRefValue(objectNumber2, 0),
      ],
    },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.contents).toEqual(
    some([makeRef(objectNumber, 0), makeRef(objectNumber2, 0)]),
  );
});

test("contents-c: /Contents 未定義なら none", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.contents).toEqual(none);
});

test("annots: /Annots が配列なら some(PdfObject[])、未定義なら none", () => {
  const objectNumber = 9;
  const objectNumber2 = 10;

  const withAnnots = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    annots: {
      type: "array",
      elements: [
        indirectRefValue(objectNumber, 0),
        indirectRefValue(objectNumber2, 0),
      ],
    },
  });
  const outcomeWith = unwrapOk(
    InheritanceResolver.resolve(
      withAnnots,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcomeWith.page.annots).toEqual(
    some([
      indirectRefValue(objectNumber, 0),
      indirectRefValue(objectNumber2, 0),
    ]),
  );

  const withoutAnnots = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcomeWithout = unwrapOk(
    InheritanceResolver.resolve(
      withoutAnnots,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcomeWithout.page.annots).toEqual(none);
});

test("userUnit: /UserUnit 未定義で 1.0", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.userUnit).toBe(1.0);
});

test("userUnit: /UserUnit が 0 なら 1.0 にフォールバック", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    userUnit: { type: "real", value: 0 },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.userUnit).toBe(1.0);
});

test("userUnit: /UserUnit が負数なら 1.0 にフォールバック", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    userUnit: { type: "real", value: -3 },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.userUnit).toBe(1.0);
});

test("userUnit: /UserUnit が Infinity なら 1.0 にフォールバック", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    userUnit: { type: "real", value: Number.POSITIVE_INFINITY },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.userUnit).toBe(1.0);
});

test("userUnit: /UserUnit が 2.5 なら 2.5 を採用", () => {
  const expectedUserUnit = 2.5;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    userUnit: { type: "real", value: 2.5 },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.userUnit).toBe(expectedUserUnit);
});

test("contents: 不正な objectNumber の indirect-ref は none として扱う", () => {
  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    contents: { type: "indirect-ref", objectNumber: 0, generationNumber: 0 },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.contents).toEqual(none);
});

test("contents: 配列内の不正な indirect-ref はスキップされる", () => {
  const objectNumber = 7;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
    contents: {
      type: "array",
      elements: [
        { type: "indirect-ref", objectNumber: 0, generationNumber: 0 },
        { type: "indirect-ref", objectNumber: 7, generationNumber: 0 },
      ],
    },
  });
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      PAGE_REF,
    ),
  );
  expect(outcome.page.contents).toEqual(some([makeRef(objectNumber, 0)]));
});

test("Rotate: NaN / Infinity は警告ありで 0 に正規化される", () => {
  const outcome = unwrapOk(
    runRotate(
      { type: "real", value: Number.POSITIVE_INFINITY },
      {},
      {
        rotate: Number.POSITIVE_INFINITY,
      },
    ),
  );
  expect(outcome.page.rotate).toBe(0);
});

test("objectRef: ResolvedPage.objectRef に渡した pageRef が入る", () => {
  const objectNumber = 42;
  const generationNumber = 5;

  const pageDict = makePageDict({
    mediaBox: boxCoordinates({ x2: 10, y2: 10 }),
  });
  const ref = makeRef(objectNumber, generationNumber);
  const outcome = unwrapOk(
    InheritanceResolver.resolve(
      pageDict,
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      { mediaBox: boxCoordinates({ x2: 10, y2: 10 }) },
      ref,
    ),
  );
  expect(outcome.page.objectRef).toBe(ref);
});
