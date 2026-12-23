import { expect, test } from "vitest";
import { GenerationNumber } from "../../generation-number/index";
import { ObjectNumber } from "../../object-number/index";
import type { PdfIndirectRef } from "../../pdf-types/index";
import { IndirectRef } from "../index";

const indirectRefValue = (objNum: number, genNum = 0): PdfIndirectRef => ({
  type: "indirect-ref",
  objectNumber: objNum,
  generationNumber: genNum,
});

test("IndirectRef.from は objectNumber が 0 のとき None を返す", () => {
  expect(IndirectRef.from(indirectRefValue(0, 0))).toEqual({ some: false });
});

test("IndirectRef.from は objectNumber が負数のとき None を返す", () => {
  expect(IndirectRef.from(indirectRefValue(-1, 0))).toEqual({ some: false });
});

test("IndirectRef.from は objectNumber が非整数のとき None を返す", () => {
  const objectNumber = 1.5;

  expect(IndirectRef.from(indirectRefValue(objectNumber, 0))).toEqual({
    some: false,
  });
});

test("IndirectRef.from は generationNumber が負数のとき None を返す", () => {
  expect(IndirectRef.from(indirectRefValue(1, -1))).toEqual({ some: false });
});

test("IndirectRef.from は generationNumber が非整数のとき None を返す", () => {
  const generationNumber = 0.5;

  expect(IndirectRef.from(indirectRefValue(1, generationNumber))).toEqual({
    some: false,
  });
});

test("IndirectRef.from は generationNumber が 65535 を超えるとき None を返す", () => {
  const generationNumber = 65536;

  expect(IndirectRef.from(indirectRefValue(1, generationNumber))).toEqual({
    some: false,
  });
});

test("IndirectRef.from は objectNumber=1, generationNumber=0 のとき Some を返す", () => {
  expect(IndirectRef.from(indirectRefValue(1, 0))).toEqual({
    some: true,
    value: {
      objectNumber: ObjectNumber.of(1),
      generationNumber: GenerationNumber.of(0),
    },
  });
});

test("IndirectRef.from は ブランド型として objectNumber と generationNumber を保持する", () => {
  const objectNumber = 7;
  const generationNumber = 3;

  expect(
    IndirectRef.from(indirectRefValue(objectNumber, generationNumber)),
  ).toEqual({
    some: true,
    value: {
      objectNumber: ObjectNumber.of(objectNumber),
      generationNumber: GenerationNumber.of(generationNumber),
    },
  });
});
