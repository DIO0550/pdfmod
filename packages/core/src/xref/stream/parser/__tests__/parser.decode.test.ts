import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { FreeObjectNumber } from "../../../../pdf/types/free-object-number/index";
import { GenerationNumber } from "../../../../pdf/types/generation-number/index";
import { ObjectNumber } from "../../../../pdf/types/object-number/index";
import { decodeXRefStreamEntries } from "../index";

test("W=[1,2,1] で Type 1 エントリ1件をデコードする", () => {
  const tokenOffset = 9;

  const data = readHexFixture("01000900");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.size).toBe(2);
  expect(result.value.entries.size).toBe(1);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
});

test("W=[1,2,1] で Type 1 エントリ3件をデコードする", () => {
  const subsectionSize = 3;
  const expectedSize = 3;
  const tokenOffset = 9;
  const tokenOffset2 = 74;
  const objectNumber = 3;
  const tokenOffset3 = 120;

  const data = readHexFixture("0100090001004a0001007800");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 4,
    index: [1, subsectionSize],
  });

  assert(result.ok);
  expect(result.value.entries.size).toBe(expectedSize);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(2))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset2),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(objectNumber))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset3),
    generationNumber: GenerationNumber.of(0),
  });
});

test("Type 0（フリーオブジェクト）エントリをデコードする", () => {
  const freeObjectNumber = 5;

  const data = readHexFixture("00000501");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 0,
    nextFreeObject: FreeObjectNumber.of(freeObjectNumber),
    generationNumber: GenerationNumber.of(1),
  });
});

test("Type 2（圧縮オブジェクト）エントリをデコードする", () => {
  const objectNumber = 10;

  const data = readHexFixture("02000a03");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 2,
    streamObject: ObjectNumber.of(objectNumber),
    indexInStream: 3,
  });
});

test("Type 0/1/2 混在エントリをデコードする", () => {
  const subsectionSize = 3;
  const expectedSize = 3;
  const freeObjectNumber = 3;
  const tokenOffset = 9;
  const objectNumber = 3;
  const objectNumber2 = 5;

  const data = readHexFixture("000003000100090002000502");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 4,
    index: [1, subsectionSize],
  });

  assert(result.ok);
  expect(result.value.entries.size).toBe(expectedSize);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 0,
    nextFreeObject: FreeObjectNumber.of(freeObjectNumber),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(2))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(objectNumber))).toEqual({
    type: 2,
    streamObject: ObjectNumber.of(objectNumber2),
    indexInStream: 2,
  });
});

test("W[0]=0 のとき Type がデフォルト 1 になる", () => {
  const tokenOffset = 9;

  const data = readHexFixture("000900");
  const result = decodeXRefStreamEntries({
    data,
    w: [0, 2, 1],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
});

test("W[1]=0 のとき Field2 が 0 としてデコードされる", () => {
  const data = new Uint8Array([0x01, 0x02]);
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 0, 1],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(0),
    generationNumber: GenerationNumber.of(2),
  });
});

test("W[2]=0 のとき Field3 がデフォルト 0 になる", () => {
  const tokenOffset = 100;

  const data = readHexFixture("010064");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 0],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
});

test("W[0]=0 かつ W[2]=0 の組み合わせ", () => {
  const tokenOffset = 50;

  const data = readHexFixture("0032");
  const result = decodeXRefStreamEntries({
    data,
    w: [0, 2, 0],
    size: 2,
    index: [1, 1],
  });

  assert(result.ok);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
});

test("/Index省略時はデフォルト [0, size] が適用され 0 番だけが登録されない", () => {
  const tokenOffset = 74;

  const data = readHexFixture("0100090001004a00");
  const result = decodeXRefStreamEntries({ data, w: [1, 2, 1], size: 2 });

  assert(result.ok);
  expect(result.value.entries.size).toBe(1);
  expect(result.value.entries.has(ObjectNumber.of(0))).toBe(false);
  expect(result.value.entries.get(ObjectNumber.of(1))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
});

test("/Index=[10, 3, 20, 2] で複数サブセクションをデコードする", () => {
  const firstObject = 10;
  const subsectionSize = 3;
  const firstObject2 = 20;
  const expectedSize = 5;
  const objectNumber = 10;
  const tokenOffset = 10;
  const objectNumber2 = 12;
  const tokenOffset2 = 30;
  const objectNumber3 = 21;
  const tokenOffset3 = 50;

  const data = readHexFixture("01000a000100140001001e000100280001003200");
  const result = decodeXRefStreamEntries({
    data,
    w: [1, 2, 1],
    size: 22,
    index: [firstObject, subsectionSize, firstObject2, 2],
  });

  assert(result.ok);
  expect(result.value.entries.size).toBe(expectedSize);
  expect(result.value.entries.get(ObjectNumber.of(objectNumber))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(objectNumber2))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset2),
    generationNumber: GenerationNumber.of(0),
  });
  expect(result.value.entries.get(ObjectNumber.of(objectNumber3))).toEqual({
    type: 1,
    offset: ByteOffset.of(tokenOffset3),
    generationNumber: GenerationNumber.of(0),
  });
});
