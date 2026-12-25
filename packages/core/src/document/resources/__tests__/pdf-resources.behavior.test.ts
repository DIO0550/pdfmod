import { expect, test } from "vitest";
import { readHexFixture } from "../../../__tests__/fixtures/index";
import type { PdfError } from "../../../pdf/errors/index";
import type {
  IndirectRef,
  PdfDictionary,
  PdfIndirectRef,
  PdfObject,
  PdfStream,
  PdfValue,
} from "../../../pdf/types/pdf-types/index";
import type { ResolveRef } from "../../../pdf/types/resolve-ref/index";
import type { Result } from "../../../utils/result/index";
import { PdfResources } from "../index";

const unwrapOk = <T>(result: Result<T, unknown>): T => {
  expect(result.ok).toBe(true);
  return (result as { ok: true; value: T }).value;
};

const unwrapErr = <E>(result: Result<unknown, E>): E => {
  expect(result.ok).toBe(false);
  return (result as { ok: false; error: E }).error;
};

const indirectRefValue = (objNum: number, genNum = 0): PdfIndirectRef => ({
  type: "indirect-ref",
  objectNumber: objNum,
  generationNumber: genNum,
});

const makeDict = (entries: [string, PdfValue][] = []): PdfDictionary => ({
  type: "dictionary",
  entries: new Map(entries),
});

const makeStream = (
  dict: PdfDictionary = makeDict(),
  data: Uint8Array = new Uint8Array(),
): PdfStream => ({
  type: "stream",
  dictionary: dict,
  data,
});

const createStubResolver = (
  store: Map<string, PdfObject | Result<PdfObject, PdfError>>,
  onResolve?: (ref: IndirectRef) => void,
): ResolveRef => {
  return async (ref: IndirectRef) => {
    onResolve?.(ref);
    const key = `${ref.objectNumber}-${ref.generationNumber}`;
    const target = store.get(key);
    if (!target) {
      return {
        ok: false,
        error: {
          code: "OBJECT_NOT_FOUND" as const,
          message: `Object ${key} not found`,
        } as unknown as PdfError,
      };
    }
    if ("ok" in target && typeof target.ok === "boolean") {
      return target;
    }
    return { ok: true, value: target as PdfObject };
  };
};

test("直値カテゴリ辞書と直値エントリの取得 (Font)", async () => {
  const fontDict = makeDict([["Type", { type: "name", value: "Font" }]]);
  const resourcesDict = makeDict([["Font", makeDict([["F1", fontDict]])]]);
  const resources = PdfResources.from(resourcesDict);
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(fontDict);
  }
});

test("間接参照カテゴリ辞書の解決", async () => {
  const fontDict = makeDict([["Type", { type: "name", value: "Font" }]]);
  const catDict = makeDict([["F1", fontDict]]);
  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(2, 0)]]),
  );
  const resolver = createStubResolver(new Map([["2-0", catDict]]));

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(fontDict);
  }
});

test("間接参照エントリ（フォント辞書）の解決", async () => {
  const objectNumber = 3;

  const fontDict = makeDict([["Type", { type: "name", value: "Font" }]]);
  const resources = PdfResources.from(
    makeDict([["Font", makeDict([["F1", indirectRefValue(objectNumber, 0)]])]]),
  );
  const resolver = createStubResolver(new Map([["3-0", fontDict]]));

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(fontDict);
  }
});

test("間接参照エントリ（XObjectストリーム）の解決", async () => {
  const objectNumber = 4;

  const xobjectStream = makeStream(
    makeDict([
      ["Type", { type: "name", value: "XObject" }],
      ["Subtype", { type: "name", value: "Image" }],
    ]),
    readHexFixture("010203"),
  );
  const resources = PdfResources.from(
    makeDict([
      ["XObject", makeDict([["Im1", indirectRefValue(objectNumber, 0)]])],
    ]),
  );
  const resolver = createStubResolver(new Map([["4-0", xobjectStream]]));

  const result = await PdfResources.lookup(
    resources,
    "XObject",
    "Im1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(xobjectStream);
  }
});

test("未知カテゴリ辞書・エントリの保持と解決 (/CustomCat)", async () => {
  const objectNumber = 5;

  const customDict = makeDict([["Data", { type: "integer", value: 123 }]]);
  const resources = PdfResources.from(
    makeDict([
      ["CustomCat", makeDict([["Item1", indirectRefValue(objectNumber, 0)]])],
    ]),
  );
  const resolver = createStubResolver(new Map([["5-0", customDict]]));

  const result = await PdfResources.lookup(
    resources,
    "CustomCat",
    "Item1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(customDict);
  }
});

test("存在しないカテゴリ名の指定", async () => {
  const resources = PdfResources.from(makeDict([["Font", makeDict()]]));
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(
    resources,
    "Shading",
    "S1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("存在しないエントリ名の指定", async () => {
  const resources = PdfResources.from(
    makeDict([["Font", makeDict([["F1", makeDict()]])]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F2", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("空のリソース辞書に対する lookup", async () => {
  const resources = PdfResources.createEmpty();
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("非推奨キー /ProcSet の無視・スキップ", async () => {
  const resources = PdfResources.from(
    makeDict([
      [
        "ProcSet",
        {
          type: "array",
          elements: [
            { type: "name", value: "PDF" },
            { type: "name", value: "Text" },
          ],
        },
      ],
    ]),
  );
  const resolver = createStubResolver(new Map());

  const catResult = await PdfResources.getCategory(
    resources,
    "ProcSet",
    resolver,
  );
  const catOpt = unwrapOk(catResult);
  expect(catOpt.some).toBe(false);

  const lookupResult = await PdfResources.lookup(
    resources,
    "ProcSet",
    "0",
    resolver,
  );
  const lookupOpt = unwrapOk(lookupResult);
  expect(lookupOpt.some).toBe(false);
});

test("hasCategory による存在判定（/ProcSet は常に false）", () => {
  const resources = PdfResources.from(
    makeDict([
      ["Font", makeDict()],
      [
        "ProcSet",
        {
          type: "array",
          elements: [{ type: "name", value: "PDF" }],
        },
      ],
    ]),
  );

  expect(PdfResources.hasCategory(resources, "Font")).toBe(true);
  expect(PdfResources.hasCategory(resources, "ProcSet")).toBe(false);
  expect(PdfResources.hasCategory(resources, "XObject")).toBe(false);
});

test("無効な間接参照（存在しないオブジェクト番号）のエラー伝播", async () => {
  const objectNumber = 999;

  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(objectNumber, 0)]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const err = unwrapErr(result);
  expect((err as unknown as { code: string }).code).toBe("OBJECT_NOT_FOUND");
});

test("循環間接参照の検出エラー伝播 (CIRCULAR_REFERENCE)", async () => {
  const objectNumber = 10;

  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(objectNumber, 0)]]),
  );
  const circularError: PdfError = {
    code: "CIRCULAR_REFERENCE" as const,
    message: "Circular reference detected",
  } as unknown as PdfError;
  const resolver = createStubResolver(
    new Map([["10-0", { ok: false, error: circularError }]]),
  );

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const err = unwrapErr(result);
  expect((err as unknown as { code: string }).code).toBe("CIRCULAR_REFERENCE");
});

test("カテゴリ値が非辞書（整数・配列等）の場合の安全な無視", async () => {
  const resources = PdfResources.from(
    makeDict([["Font", { type: "integer", value: 42 }]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("カテゴリとエントリの2段階間接参照の同時解決", async () => {
  const objectNumber = 3;

  const fontDict = makeDict([["Type", { type: "name", value: "Font" }]]);
  const catDict = makeDict([["F1", indirectRefValue(objectNumber, 0)]]);
  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(2, 0)]]),
  );
  const resolver = createStubResolver(
    new Map([
      ["2-0", catDict],
      ["3-0", fontDict],
    ]),
  );

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(fontDict);
  }
});

test("未アクセスエントリの参照解決スキップ（オンデマンド解決の検証）", async () => {
  const objectNumber = 999;

  const font1 = makeDict([["Type", { type: "name", value: "Font" }]]);
  const resolvedRefs: string[] = [];
  const resources = PdfResources.from(
    makeDict([
      [
        "Font",
        makeDict([
          ["F1", indirectRefValue(1, 0)],
          ["F2", indirectRefValue(objectNumber, 0)],
        ]),
      ],
    ]),
  );
  const resolver = createStubResolver(new Map([["1-0", font1]]), (ref) => {
    resolvedRefs.push(`${ref.objectNumber}-${ref.generationNumber}`);
  });

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  expect(resolvedRefs).toEqual(["1-0"]);
});

test("カテゴリ間接参照の解決先が非辞書型の場合のフォールバック", async () => {
  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(2, 0)]]),
  );
  const resolver = createStubResolver(
    new Map([["2-0", { type: "integer", value: 42 }]]),
  );

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("同一リソースに対する並行 lookup の競合安全性 (Promise.all)", async () => {
  const objectNumber = 3;

  const font1 = makeDict([["Name", { type: "name", value: "F1" }]]);
  const font2 = makeDict([["Name", { type: "name", value: "F2" }]]);
  const imageStream = makeStream(
    makeDict([["Subtype", { type: "name", value: "Image" }]]),
  );

  const resources = PdfResources.from(
    makeDict([
      [
        "Font",
        makeDict([
          ["F1", indirectRefValue(1, 0)],
          ["F2", indirectRefValue(2, 0)],
        ]),
      ],
      ["XObject", makeDict([["Im1", indirectRefValue(objectNumber, 0)]])],
    ]),
  );

  const resolver = createStubResolver(
    new Map<string, PdfObject>([
      ["1-0", font1],
      ["2-0", font2],
      ["3-0", imageStream],
    ]),
  );

  const [res1, res2, res3] = await Promise.all([
    PdfResources.lookup(resources, "Font", "F1", resolver),
    PdfResources.lookup(resources, "Font", "F2", resolver),
    PdfResources.lookup(resources, "XObject", "Im1", resolver),
  ]);

  expect(unwrapOk(res1).some).toBe(true);
  expect(unwrapOk(res2).some).toBe(true);
  expect(unwrapOk(res3).some).toBe(true);
});

test("同一入力に対する lookup のべき等性", async () => {
  const fontDict = makeDict();
  const resources = PdfResources.from(
    makeDict([["Font", makeDict([["F1", fontDict]])]]),
  );
  const resolver = createStubResolver(new Map());

  const first = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const second = await PdfResources.lookup(resources, "Font", "F1", resolver);

  expect(unwrapOk(first)).toEqual(unwrapOk(second));
});

test("標準カテゴリ /ExtGState（グラフィックス状態辞書）の解決", async () => {
  const gsDict = makeDict([
    ["Type", { type: "name", value: "ExtGState" }],
    ["ca", { type: "real", value: 0.5 }],
  ]);
  const resources = PdfResources.from(
    makeDict([["ExtGState", makeDict([["GS1", gsDict]])]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(
    resources,
    "ExtGState",
    "GS1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(gsDict);
  }
});

test("標準カテゴリ /ColorSpace（色空間辞書・配列）の解決", async () => {
  const objectNumber = 7;
  const objectNumber2 = 6;

  const colorSpaceArray: PdfValue = {
    type: "array",
    elements: [
      { type: "name", value: "ICCBased" },
      indirectRefValue(objectNumber, 0),
    ],
  };
  const resources = PdfResources.from(
    makeDict([
      ["ColorSpace", makeDict([["CS1", indirectRefValue(objectNumber2, 0)]])],
    ]),
  );
  const resolver = createStubResolver(new Map([["6-0", colorSpaceArray]]));

  const result = await PdfResources.lookup(
    resources,
    "ColorSpace",
    "CS1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(colorSpaceArray);
  }
});

test("標準カテゴリ /Pattern（タイリングパターンストリーム）の解決", async () => {
  const objectNumber = 8;

  const patternStream = makeStream(
    makeDict([
      ["Type", { type: "name", value: "Pattern" }],
      ["PatternType", { type: "integer", value: 1 }],
    ]),
  );
  const resources = PdfResources.from(
    makeDict([
      ["Pattern", makeDict([["P1", indirectRefValue(objectNumber, 0)]])],
    ]),
  );
  const resolver = createStubResolver(new Map([["8-0", patternStream]]));

  const result = await PdfResources.lookup(
    resources,
    "Pattern",
    "P1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(patternStream);
  }
});

test("標準カテゴリ /Shading（シェーディング辞書）の解決", async () => {
  const shadingDict = makeDict([
    ["ShadingType", { type: "integer", value: 2 }],
  ]);
  const resources = PdfResources.from(
    makeDict([["Shading", makeDict([["Sh1", shadingDict]])]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(
    resources,
    "Shading",
    "Sh1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(shadingDict);
  }
});

test("標準カテゴリ /Properties（マークされたコンテンツのプロパティ）の解決", async () => {
  const objectNumber = 9;

  const propDict = makeDict([
    [
      "Title",
      {
        type: "string",
        value: new TextEncoder().encode("H"),
        encoding: "literal",
      },
    ],
  ]);
  const resources = PdfResources.from(
    makeDict([
      ["Properties", makeDict([["Prop1", indirectRefValue(objectNumber, 0)]])],
    ]),
  );
  const resolver = createStubResolver(new Map([["9-0", propDict]]));

  const result = await PdfResources.lookup(
    resources,
    "Properties",
    "Prop1",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(propDict);
  }
});

test("PdfResources.from の引数省略・undefined による空辞書初期化", () => {
  const fromUndefined = PdfResources.from(undefined);
  const fromOmitted = PdfResources.from();

  expect(fromUndefined.dictionary.entries.size).toBe(0);
  expect(fromOmitted.dictionary.entries.size).toBe(0);
});

test("PdfResources.getCategory 単体での解決とフォールバック", async () => {
  const fontCat = makeDict([["F1", makeDict()]]);
  const resources = PdfResources.from(
    makeDict([
      ["Font", indirectRefValue(2, 0)],
      ["XObject", { type: "integer", value: 42 }],
    ]),
  );
  const resolver = createStubResolver(new Map([["2-0", fontCat]]));

  const fontRes = await PdfResources.getCategory(resources, "Font", resolver);
  const fontOpt = unwrapOk(fontRes);
  expect(fontOpt.some).toBe(true);
  if (fontOpt.some) {
    expect(fontOpt.value).toBe(fontCat);
  }

  const xobjectRes = await PdfResources.getCategory(
    resources,
    "XObject",
    resolver,
  );
  const xobjectOpt = unwrapOk(xobjectRes);
  expect(xobjectOpt.some).toBe(false);

  const procSetRes = await PdfResources.getCategory(
    resources,
    "ProcSet",
    resolver,
  );
  const procSetOpt = unwrapOk(procSetRes);
  expect(procSetOpt.some).toBe(false);
});

test("空カテゴリ辞書に対する lookup の安全な終了", async () => {
  const resources = PdfResources.from(makeDict([["Font", makeDict()]]));
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(false);
});

test("エントリ値が直接プリミティブオブジェクトの場合の透過的解決", async () => {
  const nameVal: PdfValue = { type: "name", value: "Title" };
  const resources = PdfResources.from(
    makeDict([["Properties", makeDict([["Tag", nameVal]])]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(
    resources,
    "Properties",
    "Tag",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(nameVal);
  }
});

test("リソース名に特殊文字・エスケープが含まれる場合の lookup", async () => {
  const fontDict = makeDict();
  const resources = PdfResources.from(
    makeDict([["Font", makeDict([["F#201", fontDict]])]]),
  );
  const resolver = createStubResolver(new Map());

  const result = await PdfResources.lookup(
    resources,
    "Font",
    "F#201",
    resolver,
  );
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toBe(fontDict);
  }
});

test("エントリ間接参照の先が null オブジェクトの場合の返却", async () => {
  const objectNumber = 10;

  const nullObj: PdfObject = { type: "null" };
  const resources = PdfResources.from(
    makeDict([["Font", makeDict([["F1", indirectRefValue(objectNumber, 0)]])]]),
  );
  const resolver = createStubResolver(new Map([["10-0", nullObj]]));

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  if (opt.some) {
    expect(opt.value).toEqual({ type: "null" });
  }
});

test("エントリレベルでの間接参照先不在エラーの伝播", async () => {
  const objectNumber = 999;

  const catDict = makeDict([["F1", indirectRefValue(objectNumber, 0)]]);
  const resources = PdfResources.from(
    makeDict([["Font", indirectRefValue(2, 0)]]),
  );
  const resolver = createStubResolver(new Map([["2-0", catDict]]));

  const result = await PdfResources.lookup(resources, "Font", "F1", resolver);
  const err = unwrapErr(result);
  expect((err as unknown as { code: string }).code).toBe("OBJECT_NOT_FOUND");
});

test("大規模リソース辞書（100+エントリ）でのオンデマンド lookup の性能・安全確認", async () => {
  const iterationCount = 100;

  const largeEntries: [string, PdfValue][] = [];
  const store = new Map<string, PdfObject>();
  for (let i = 1; i <= iterationCount; i++) {
    const iterationCount = 100;

    largeEntries.push([`F${i}`, indirectRefValue(iterationCount + i, 0)]);
    store.set(
      `${iterationCount + i}-0`,
      makeDict([["ID", { type: "integer", value: i }]]),
    );
  }
  const resources = PdfResources.from(
    makeDict([["Font", makeDict(largeEntries)]]),
  );
  const resolvedList: string[] = [];
  const resolver = createStubResolver(store, (ref) => {
    resolvedList.push(`${ref.objectNumber}-${ref.generationNumber}`);
  });

  const result = await PdfResources.lookup(resources, "Font", "F50", resolver);
  const opt = unwrapOk(result);
  expect(opt.some).toBe(true);
  expect(resolvedList).toEqual(["150-0"]);
});
