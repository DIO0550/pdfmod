import { expect, test } from "vitest";
import { boxCoordinates } from "../../../__tests__/geometry/index";
import { GenerationNumber } from "../../../pdf/types/generation-number/index";
import type { IndirectRef } from "../../../pdf/types/indirect-ref/index";
import { ObjectNumber } from "../../../pdf/types/object-number/index";
import { none } from "../../../utils/option/index";
import type {
  PageRotate,
  PdfRectangle,
  ResolvedPage,
} from "../../page-tree/resolved-page";
import { PdfPage } from "../../pdf-page";
import { PdfResources } from "../../resources/index";

const rotationDegrees = 180;
const rotationDegrees2 = 90;
const rotationDegrees3 = 270;

const makeRef = (objNum: number, genNum = 0): IndirectRef => ({
  objectNumber: ObjectNumber.of(objNum),
  generationNumber: GenerationNumber.of(genNum),
});

interface MakeResolvedPageArgs {
  mediaBox?: PdfRectangle;
  cropBox?: PdfRectangle;
  rotate?: PageRotate;
  userUnit?: number;
  objectRef?: IndirectRef;
  resources?: PdfResources;
}

const makeResolvedPage = (args: MakeResolvedPageArgs = {}): ResolvedPage => {
  const mediaBox = args.mediaBox ?? boxCoordinates({ x2: 100, y2: 200 });
  return {
    mediaBox,
    cropBox: args.cropBox ?? mediaBox,
    rotate: args.rotate ?? 0,
    userUnit: args.userUnit ?? 1.0,
    resources: args.resources ?? PdfResources.createEmpty(),
    contents: none,
    annots: none,
    objectRef: args.objectRef ?? makeRef(1, 0),
  };
};

test.each([
  {
    label: "PP-001 rotate=0  userUnit=1.0",
    rotate: 0 as PageRotate,
    userUnit: 1.0,
    expectW: 100,
    expectH: 200,
  },
  {
    label: "PP-001 rotate=180 userUnit=1.0",
    rotate: rotationDegrees as PageRotate,
    userUnit: 1.0,
    expectW: 100,
    expectH: 200,
  },
  {
    label: "PP-002 rotate=90  userUnit=1.0",
    rotate: rotationDegrees2 as PageRotate,
    userUnit: 1.0,
    expectW: 200,
    expectH: 100,
  },
  {
    label: "PP-002 rotate=270 userUnit=1.0",
    rotate: rotationDegrees3 as PageRotate,
    userUnit: 1.0,
    expectW: 200,
    expectH: 100,
  },
  {
    label: "PP-003 rotate=0   userUnit=2.0",
    rotate: 0 as PageRotate,
    userUnit: 2.0,
    expectW: 200,
    expectH: 400,
  },
  {
    label: "PP-003 rotate=90  userUnit=0.5",
    rotate: rotationDegrees2 as PageRotate,
    userUnit: 0.5,
    expectW: 100,
    expectH: 50,
  },
  {
    label: "PP-003 rotate=180 userUnit=2.0",
    rotate: rotationDegrees as PageRotate,
    userUnit: 2.0,
    expectW: 200,
    expectH: 400,
  },
  {
    label: "PP-003 rotate=270 userUnit=0.5",
    rotate: rotationDegrees3 as PageRotate,
    userUnit: 0.5,
    expectW: 100,
    expectH: 50,
  },
])("$label のとき width/height が PP ルールどおり算出される", ({
  rotate,
  userUnit,
  expectW,
  expectH,
}) => {
  const page = PdfPage.from(makeResolvedPage({ rotate, userUnit }));
  expect(page.width).toBe(expectW);
  expect(page.height).toBe(expectH);
});

test("非原点 mediaBox でも rotate=0 のとき width = urx-llx, height = ury-lly", () => {
  const expectedWidth = 100;
  const expectedHeight = 200;

  const page = PdfPage.from(
    makeResolvedPage({
      mediaBox: boxCoordinates({ x1: 10, y1: 20, x2: 110, y2: 220 }),
      rotate: 0,
      userUnit: 1.0,
    }),
  );
  expect(page.width).toBe(expectedWidth);
  expect(page.height).toBe(expectedHeight);
});

test("非原点 mediaBox でも rotate=90 のとき width = ury-lly, height = urx-llx", () => {
  const expectedWidth = 200;
  const expectedHeight = 100;

  const page = PdfPage.from(
    makeResolvedPage({
      mediaBox: boxCoordinates({ x1: 10, y1: 20, x2: 110, y2: 220 }),
      rotate: 90,
      userUnit: 1.0,
    }),
  );
  expect(page.width).toBe(expectedWidth);
  expect(page.height).toBe(expectedHeight);
});

test("mediaBox プロパティが ResolvedPage.mediaBox の値と一致する", () => {
  const mediaBox: PdfRectangle = boxCoordinates({ x2: 100, y2: 200 });
  const page = PdfPage.from(makeResolvedPage({ mediaBox }));
  expect(page.mediaBox).toEqual(boxCoordinates({ x2: 100, y2: 200 }));
});

test("cropBox プロパティが ResolvedPage.cropBox の値と一致する（mediaBox と異なる場合）", () => {
  const page = PdfPage.from(
    makeResolvedPage({
      mediaBox: boxCoordinates({ x2: 100, y2: 200 }),
      cropBox: boxCoordinates({ x1: 10, y1: 20, x2: 90, y2: 180 }),
    }),
  );
  expect(page.cropBox).toEqual(
    boxCoordinates({ x1: 10, y1: 20, x2: 90, y2: 180 }),
  );
});

test("cropBox プロパティが ResolvedPage.cropBox の値と一致する（mediaBox と参照同一の場合）", () => {
  const mediaBox: PdfRectangle = boxCoordinates({ x2: 100, y2: 200 });
  const page = PdfPage.from(makeResolvedPage({ mediaBox, cropBox: mediaBox }));
  expect(page.cropBox).toEqual(boxCoordinates({ x2: 100, y2: 200 }));
  expect(page.cropBox).toBe(page.mediaBox);
});

test("rotate プロパティが ResolvedPage.rotate の値と一致する", () => {
  const expectedRotate = 270;

  const page = PdfPage.from(makeResolvedPage({ rotate: 270 }));
  expect(page.rotate).toBe(expectedRotate);
});

test("userUnit プロパティが ResolvedPage.userUnit の値と一致する", () => {
  const expectedUserUnit = 1.5;

  const page = PdfPage.from(makeResolvedPage({ userUnit: 1.5 }));
  expect(page.userUnit).toBe(expectedUserUnit);
});

test("ref プロパティが ResolvedPage.objectRef の値と一致する", () => {
  const objectNumber = 7;

  const ref = makeRef(objectNumber, 2);
  const page = PdfPage.from(makeResolvedPage({ objectRef: ref }));
  expect(page.ref).toBe(ref);
});

test("正規化済み mediaBox [0, 0, 612, 792] から構築すると width/height が正の値になり、mediaBox がそのまま公開される", () => {
  const expectedWidth = 612;
  const expectedHeight = 792;

  const page = PdfPage.from(
    makeResolvedPage({ mediaBox: boxCoordinates({ x2: 612, y2: 792 }) }),
  );
  expect(page.width).toBe(expectedWidth);
  expect(page.height).toBe(expectedHeight);
  expect(page.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});

test("負座標を含む正規化済み mediaBox [-10, -20, 100, 200] でも width/height は正の値になる", () => {
  const expectedWidth = 110;
  const expectedHeight = 220;

  const page = PdfPage.from(
    makeResolvedPage({
      mediaBox: boxCoordinates({ x1: -10, y1: -20, x2: 100, y2: 200 }),
    }),
  );
  expect(page.width).toBe(expectedWidth);
  expect(page.height).toBe(expectedHeight);
});

test("退化した mediaBox [0, 0, 0, 0] から構築すると width/height が 0 になり例外は出ない", () => {
  const page = PdfPage.from(makeResolvedPage({ mediaBox: [0, 0, 0, 0] }));
  expect(page.width).toBe(0);
  expect(page.height).toBe(0);
  expect(page.mediaBox).toEqual([0, 0, 0, 0]);
});

test("PdfPage.from による resources プロパティの保持・公開", () => {
  const customResources = PdfResources.from({
    type: "dictionary",
    entries: new Map([["Font", { type: "name", value: "F1" }]]),
  });
  const resolved = makeResolvedPage({ resources: customResources });
  const page = PdfPage.from(resolved);
  expect(page.resources).toBe(customResources);
  expect(page.resources.dictionary.entries.get("Font")).toEqual({
    type: "name",
    value: "F1",
  });
});
