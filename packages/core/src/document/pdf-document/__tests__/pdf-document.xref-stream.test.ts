import { assert, expect, test } from "vitest";
import { boxCoordinates } from "../../../__tests__/geometry/index";
import { PdfDocument } from "../../pdf-document";
import {
  buildHybridReferencePdfWithXRefStm,
  buildPdfWithIncrementalUpdateViaXRefStream,
  buildPdfWithXRefStreamAndExtendsObjStm,
  buildPdfWithXRefStreamAndObjStm,
  buildSinglePagePdfWithXRefStream,
} from "./pdf-document.xref-stream.test.helpers";

test("xrefストリームのみを持つPDFをloadでき、ページが解決される", async () => {
  const result = await PdfDocument.load(buildSinglePagePdfWithXRefStream());

  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});

test("テキストxref(旧)とxrefストリーム(新)の/Prevチェーンを辿り最新Rootのページ構造を観測する", async () => {
  const result = await PdfDocument.load(
    buildPdfWithIncrementalUpdateViaXRefStream(),
  );

  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 200, y2: 300 }));
});

test("xrefストリームのtype=2エントリ経由でObjStm内のCatalog/Pages/Pageが解決される", async () => {
  const result = await PdfDocument.load(buildPdfWithXRefStreamAndObjStm());

  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});

test("Extends付きObjStmを実際の格納先とindexで参照するPDFを読み込める", async () => {
  const result = await PdfDocument.load(
    buildPdfWithXRefStreamAndExtendsObjStm(),
  );
  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 300, y2: 400 }));
});

test("ハイブリッド参照ファイル(/XRefStm)経由でObjStm内のみに存在するPageが解決される", async () => {
  const result = await PdfDocument.load(buildHybridReferencePdfWithXRefStm());

  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});

test("補助ストリーム自体に/Rootが無いハイブリッド参照ファイルでもObjStm内のPageが解決される", async () => {
  const result = await PdfDocument.load(
    buildHybridReferencePdfWithXRefStm({ includeRootInStream: false }),
  );

  assert(result.ok);
  expect(result.value.pageCount).toBe(1);
  const page = result.value.getPage(0);
  assert(page.some);
  expect(page.value.mediaBox).toEqual(boxCoordinates({ x2: 612, y2: 792 }));
});
