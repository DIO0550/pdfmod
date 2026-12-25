import { expectTypeOf, test } from "vitest";
import type { PdfStream } from "../../../../pdf/types/index";
import type { PdfShading, PdfShadingType } from "../index";

const radial = 3;
const freeFormMesh = 4;
const latticeMesh = 5;
const coonsPatchMesh = 6;
const tensorPatchMesh = 7;

test("ShadingTypeは1〜7に閉じメッシュの型にはストリームが必須になる", () => {
  expectTypeOf<PdfShadingType>().toEqualTypeOf<
    | 1
    | 2
    | typeof radial
    | typeof freeFormMesh
    | typeof latticeMesh
    | typeof coonsPatchMesh
    | typeof tensorPatchMesh
  >();
  expectTypeOf<number>().not.toMatchTypeOf<PdfShadingType>();
  expectTypeOf<
    Extract<
      PdfShading,
      {
        shadingType:
          | typeof freeFormMesh
          | typeof latticeMesh
          | typeof coonsPatchMesh
          | typeof tensorPatchMesh;
      }
    >["stream"]
  >().toEqualTypeOf<PdfStream>();
});
