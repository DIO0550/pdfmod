import { expect, test } from "vitest";
import {
  ByteOffset,
  CatalogParser,
  ContentStreamInterpreter,
  ContentStreamTokenizer,
  DocumentInfoParser,
  FreeObjectNumber,
  GenerationNumber,
  GraphicsState,
  GraphicsStateStack,
  InheritanceResolver,
  Interop,
  LRUCache,
  ObjectNumber,
  ObjectParser,
  ObjectStore,
  ObjectStreamHeader,
  OperandStack,
  Operator,
  type OperatorHandler,
  OperatorRegistry,
  Option,
  PageTreeWalker,
  PdfDocument,
  PdfPage,
  PdfTrapped,
  PdfVersion,
  parseTrailer,
  parseXRefTable,
  Result,
  StringArrayEx,
  scanFallback,
  scanStartXRef,
  Tokenizer,
  TokenType,
} from "../index";

test.each([
  {
    name: "ContentStreamInterpreter.execute",
    value: ContentStreamInterpreter.execute,
  },
  { name: "ContentStreamTokenizer", value: ContentStreamTokenizer },
  { name: "GraphicsState.create", value: GraphicsState.create },
  { name: "GraphicsState.update", value: GraphicsState.update },
  { name: "GraphicsStateStack.create", value: GraphicsStateStack.create },
  { name: "OperandStack.create", value: OperandStack.create },
  { name: "OperatorRegistry.create", value: OperatorRegistry.create },
  { name: "Tokenizer", value: Tokenizer },
  { name: "LRUCache.create", value: LRUCache.create },
  { name: "scanStartXRef", value: scanStartXRef },
  { name: "scanFallback", value: scanFallback },
  { name: "parseXRefTable", value: parseXRefTable },
  { name: "parseTrailer", value: parseTrailer },
  { name: "ObjectParser.parse", value: ObjectParser.parse },
  {
    name: "ObjectParser.parseIndirectObject",
    value: ObjectParser.parseIndirectObject,
  },
  { name: "ObjectStore.create", value: ObjectStore.create },
  { name: "ObjectStreamHeader.parse", value: ObjectStreamHeader.parse },
  { name: "CatalogParser.parse", value: CatalogParser.parse },
  { name: "PageTreeWalker.walk", value: PageTreeWalker.walk },
  { name: "InheritanceResolver.resolve", value: InheritanceResolver.resolve },
  { name: "DocumentInfoParser.parse", value: DocumentInfoParser.parse },
  { name: "PdfTrapped.create", value: PdfTrapped.create },
  { name: "PdfPage.from", value: PdfPage.from },
  { name: "PdfDocument.load", value: PdfDocument.load },
  { name: "Result.ok", value: Result.ok },
  { name: "Result.err", value: Result.err },
  { name: "Result.map", value: Result.map },
  { name: "Option.some", value: Option.some },
  { name: "Option.map", value: Option.map },
])("$nameがルートからexportされている", ({ value }) => {
  expect(typeof value).toBe("function");
});

test("PdfVersionコンパニオンがルートからexportされている", () => {
  expect(PdfVersion.create("1.7").ok).toBe(true);
  expect(PdfVersion.create("bogus").ok).toBe(false);
});

test("ObjectNumberコンパニオンがルートからexportされている", () => {
  expect(ObjectNumber.of(1)).toBe(1);
  expect(ObjectNumber.create(1).ok).toBe(true);
});

test("FreeObjectNumberコンパニオンがルートからexportされている", () => {
  expect(FreeObjectNumber.of(0)).toBe(0);
  expect(FreeObjectNumber.create(0).ok).toBe(true);
});

test("GenerationNumberコンパニオンがルートからexportされている", () => {
  expect(GenerationNumber.of(0)).toBe(0);
  expect(GenerationNumber.create(0).ok).toBe(true);
});

test("ByteOffsetコンパニオンがルートからexportされている", () => {
  const byteOffset = 100;
  const expectedOffset = 100;
  const byteOffset2 = 10;
  const byteOffset3 = 20;
  const expectedValue = 30;

  expect(ByteOffset.of(byteOffset)).toBe(expectedOffset);
  expect(ByteOffset.create(0).ok).toBe(true);
  expect(
    ByteOffset.add(ByteOffset.of(byteOffset2), ByteOffset.of(byteOffset3)),
  ).toBe(expectedValue);
});

test("TokenType enumがルートからexportされている", () => {
  expect(TokenType.Integer).toBeDefined();
  expect(TokenType.EOF).toBeDefined();
  expect(TokenType.Operator).toBeDefined();
});

test("Operatorコンパニオンがルートからexportされている", () => {
  const moveOffset = 42;
  const expectedOffset = 42;

  const op = Operator.of("m", ByteOffset.of(moveOffset));
  expect(op.type).toBe(TokenType.Operator);
  expect(op.value).toBe("m");
  expect(op.offset).toBe(expectedOffset);
});

test("OperatorRegistry.registerでルート公開済みのAPIだけからoperatorを拡張できる", () => {
  const handler: OperatorHandler = (context) => Result.ok(context);
  const registry = OperatorRegistry.create();
  const result = OperatorRegistry.register(registry, "m", handler);
  const updated = Result.unwrapOr(result, registry);

  expect(result.ok).toBe(true);
  expect(updated).not.toBe(registry);
  expect(OperatorRegistry.lookup(updated, "m")).toEqual({
    some: true,
    value: handler,
  });
});

test("StringArrayExがルートからexportされている", () => {
  // firstMissing / containsAll / allMissing の 3 メソッドが root から
  // 取り出せることを確認。runtime 露出の回帰防止。
  expect(typeof StringArrayEx.firstMissing).toBe("function");
  expect(typeof StringArrayEx.containsAll).toBe("function");
  expect(typeof StringArrayEx.allMissing).toBe("function");
});

test("Interop.toOptionがルートからexportされている", () => {
  const successValue = 42;

  expect(Interop.toOption(Result.ok(successValue))).toEqual({
    some: true,
    value: 42,
  });
});

test("Interop.toResultがルートからexportされている", () => {
  expect(Interop.toResult(Option.none, "missing")).toEqual({
    ok: false,
    error: "missing",
  });
});

test("Option.noneがルートからexportされている", () => {
  // none は関数ではなく freeze 済みシングルトンなので test.each の typeof 検査に載せられない。
  expect(Option.none).toEqual({ some: false });
});

test("ContentStreamTokenizerの初期positionが0である", () => {
  const tokenizer = new ContentStreamTokenizer(new Uint8Array());
  expect(tokenizer.position).toBe(0);
});

test("StreamResolver および ObjectStreamBody がルートから export されていない", async () => {
  const rootExports = await import("../index");
  expect("ObjectStreamBody" in rootExports).toBe(false);
  expect("StreamResolver" in rootExports).toBe(false);
});

test("objects バレルから LRUCache が export されていない（隔離検証）", async () => {
  const objectsExports = await import("../objects/index");
  expect("LRUCache" in objectsExports).toBe(false);
});

test("utils バレルから LRUCache が export されている", async () => {
  const utilsExports = await import("../utils/index");
  expect("LRUCache" in utilsExports).toBe(true);
  expect(typeof utilsExports.LRUCache.create).toBe("function");
});
