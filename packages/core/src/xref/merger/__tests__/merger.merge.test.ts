import { assert, expect, test } from "vitest";
import type { PdfError } from "../../../pdf/errors/index";
import { ByteOffset } from "../../../pdf/types/byte-offset/index";
import { FreeObjectNumber } from "../../../pdf/types/free-object-number/index";
import { GenerationNumber } from "../../../pdf/types/generation-number/index";
import type {
  TrailerDict,
  XRefEntry,
  XRefTable,
} from "../../../pdf/types/index";
import { ObjectNumber } from "../../../pdf/types/object-number/index";
import type { Result } from "../../../utils/result/index";
import { err, ok } from "../../../utils/result/index";
import { mergeXRefChain } from "../index";

const dummyRoot = {
  objectNumber: ObjectNumber.of(1),
  generationNumber: GenerationNumber.of(0),
};

function usedEntry(offset: number, gen = 0): XRefEntry {
  return {
    type: 1,
    offset: ByteOffset.of(offset),
    generationNumber: GenerationNumber.of(gen),
  };
}

function freeEntry(nextFree: number, gen = 0): XRefEntry {
  return {
    type: 0,
    nextFreeObject: FreeObjectNumber.of(nextFree),
    generationNumber: GenerationNumber.of(gen),
  };
}

function compressedEntry(streamObj: number, index: number): XRefEntry {
  return {
    type: 2,
    streamObject: ObjectNumber.of(streamObj),
    indexInStream: index,
  };
}

function makeXRef(
  entries: Array<[number, XRefEntry]>,
  size: number,
): XRefTable {
  return {
    entries: new Map(entries.map(([n, e]) => [ObjectNumber.of(n), e])),
    size,
  };
}

function makeTrailer(size: number, prev?: number): TrailerDict {
  return {
    root: dummyRoot,
    size,
    prev: prev !== undefined ? ByteOffset.of(prev) : undefined,
  };
}

type ParseCallback = (
  offset: ByteOffset,
) => Promise<Result<{ xref: XRefTable; trailer: TrailerDict }, PdfError>>;

function stubMap(
  entries: Array<[number, { xref: XRefTable; trailer: TrailerDict }]>,
): Map<ByteOffset, { xref: XRefTable; trailer: TrailerDict }> {
  return new Map(entries.map(([n, v]) => [ByteOffset.of(n), v]));
}

function callbackFromMap(
  table: Map<ByteOffset, { xref: XRefTable; trailer: TrailerDict }>,
): ParseCallback {
  return async (offset: ByteOffset) => {
    const entry = table.get(offset);
    return entry
      ? ok(entry)
      : err({
          code: "XREF_TABLE_INVALID" as const,
          message: "unexpected offset",
        });
  };
}

test("単一xref（/Prevなし）: コールバック1回呼び出し、そのままのXRefTableとTrailerDictが返る", async () => {
  const generationNumber = 65535;
  const objectOffset = 100;
  const xrefOffset = 500;
  const byteOffset = 500;

  const xref = makeXRef(
    [
      [0, freeEntry(0, generationNumber)],
      [1, usedEntry(objectOffset)],
    ],
    2,
  );
  const trailer = makeTrailer(2);
  const callback = callbackFromMap(stubMap([[xrefOffset, { xref, trailer }]]));

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.entries.size).toBe(2);
  expect(result.value.mergedXRef.size).toBe(2);
  expect(result.value.latestTrailer.root).toEqual(dummyRoot);
  expect(result.value.latestTrailer.size).toBe(2);
});

test("2段チェーン: 新しいエントリが古いエントリを上書きする", async () => {
  const generationNumber = 65535;
  const objectOffset = 100;
  const objectOffset2 = 200;
  const objectOffset3 = 300;
  const xrefSize = 3;
  const xrefOffset = 500;
  const trailerSize = 3;
  const previousOffset = 100;
  const xrefOffset2 = 100;
  const byteOffset = 500;
  const expectedSize = 3;
  const expectedOffset = 200;

  const oldXRef = makeXRef(
    [
      [0, freeEntry(0, generationNumber)],
      [1, usedEntry(objectOffset)],
    ],
    2,
  );
  const newXRef = makeXRef(
    [
      [1, usedEntry(objectOffset2)],
      [2, usedEntry(objectOffset3)],
    ],
    xrefSize,
  );
  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        { xref: newXRef, trailer: makeTrailer(trailerSize, previousOffset) },
      ],
      [xrefOffset2, { xref: oldXRef, trailer: makeTrailer(2) }],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.entries.size).toBe(expectedSize);
  const entry1 = result.value.mergedXRef.entries.get(ObjectNumber.of(1));
  assert(entry1 !== undefined && entry1.type === 1);
  expect(entry1.offset).toBe(expectedOffset);
  expect(result.value.latestTrailer.root).toEqual(dummyRoot);
});

test("3段チェーン: 古い順にマージされ、最新が優先", async () => {
  const xrefOffset = 300;
  const objectOffset = 40;
  const objectNumber = 3;
  const objectOffset2 = 50;
  const xrefSize = 8;
  const trailerSize = 8;
  const previousOffset = 200;
  const xrefOffset2 = 200;
  const objectOffset3 = 20;
  const objectOffset4 = 30;
  const xrefSize2 = 10;
  const trailerSize2 = 10;
  const previousOffset2 = 50;
  const xrefOffset3 = 50;
  const objectOffset5 = 10;
  const xrefSize3 = 5;
  const trailerSize3 = 5;
  const byteOffset = 300;
  const expectedOffset = 20;
  const expectedOffset2 = 40;
  const expectedOffset3 = 50;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef(
            [
              [2, usedEntry(objectOffset)],
              [objectNumber, usedEntry(objectOffset2)],
            ],
            xrefSize,
          ),
          trailer: makeTrailer(trailerSize, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef(
            [
              [1, usedEntry(objectOffset3)],
              [2, usedEntry(objectOffset4)],
            ],
            xrefSize2,
          ),
          trailer: makeTrailer(trailerSize2, previousOffset2),
        },
      ],
      [
        xrefOffset3,
        {
          xref: makeXRef([[1, usedEntry(objectOffset5)]], xrefSize3),
          trailer: makeTrailer(trailerSize3),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  const entry1 = result.value.mergedXRef.entries.get(ObjectNumber.of(1));
  assert(entry1 !== undefined && entry1.type === 1);
  expect(entry1.offset).toBe(expectedOffset);

  const entry2 = result.value.mergedXRef.entries.get(ObjectNumber.of(2));
  assert(entry2 !== undefined && entry2.type === 1);
  expect(entry2.offset).toBe(expectedOffset2);

  const entry3 = result.value.mergedXRef.entries.get(
    ObjectNumber.of(objectNumber),
  );
  assert(entry3 !== undefined && entry3.type === 1);
  expect(entry3.offset).toBe(expectedOffset3);
});

test("エントリの上書き: 同一ObjectNumberのエントリが新しい方で上書き", async () => {
  const xrefOffset = 500;
  const objectNumber = 5;
  const objectOffset = 999;
  const xrefSize = 6;
  const trailerSize = 6;
  const objectOffset2 = 100;
  const byteOffset = 500;
  const expectedOffset = 999;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[objectNumber, usedEntry(objectOffset)]], xrefSize),
          trailer: makeTrailer(trailerSize, 0),
        },
      ],
      [
        0,
        {
          xref: makeXRef([[objectNumber, usedEntry(objectOffset2)]], xrefSize),
          trailer: makeTrailer(trailerSize),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  const entry = result.value.mergedXRef.entries.get(
    ObjectNumber.of(objectNumber),
  );
  assert(entry !== undefined && entry.type === 1);
  expect(entry.offset).toBe(expectedOffset);
});

test("重複しないエントリ: 各テーブル固有のエントリがすべてマージ結果に含まれる", async () => {
  const xrefOffset = 400;
  const objectOffset = 200;
  const xrefSize = 3;
  const trailerSize = 3;
  const previousOffset = 50;
  const xrefOffset2 = 50;
  const objectOffset2 = 100;
  const byteOffset = 400;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[2, usedEntry(objectOffset)]], xrefSize),
          trailer: makeTrailer(trailerSize, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[1, usedEntry(objectOffset2)]], 2),
          trailer: makeTrailer(2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.entries.size).toBe(2);
  expect(result.value.mergedXRef.entries.has(ObjectNumber.of(1))).toBe(true);
  expect(result.value.mergedXRef.entries.has(ObjectNumber.of(2))).toBe(true);
});

test("free entry による used entry の上書き: type=0 が type=1 を無効化", async () => {
  const xrefOffset = 400;
  const previousOffset = 50;
  const xrefOffset2 = 50;
  const objectOffset = 100;
  const byteOffset = 400;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[1, freeEntry(0, 1)]], 2),
          trailer: makeTrailer(2, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[1, usedEntry(objectOffset)]], 2),
          trailer: makeTrailer(2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  const entry = result.value.mergedXRef.entries.get(ObjectNumber.of(1));
  assert(entry !== undefined);
  expect(entry.type).toBe(0);
});

test("compressed entry (type=2) による used entry (type=1) の上書き", async () => {
  const xrefOffset = 400;
  const streamNumber = 10;
  const previousOffset = 50;
  const xrefOffset2 = 50;
  const objectOffset = 100;
  const byteOffset = 400;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[1, compressedEntry(streamNumber, 0)]], 2),
          trailer: makeTrailer(2, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[1, usedEntry(objectOffset)]], 2),
          trailer: makeTrailer(2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  const entry = result.value.mergedXRef.entries.get(ObjectNumber.of(1));
  assert(entry !== undefined);
  expect(entry.type).toBe(2);
});

test("/Prev = 0（ByteOffset(0)）を持つ trailer が正しく辿られる", async () => {
  const xrefOffset = 500;
  const objectOffset = 200;
  const xrefSize = 3;
  const trailerSize = 3;
  const objectOffset2 = 100;
  const byteOffset = 500;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[2, usedEntry(objectOffset)]], xrefSize),
          trailer: makeTrailer(trailerSize, 0),
        },
      ],
      [
        0,
        {
          xref: makeXRef([[1, usedEntry(objectOffset2)]], 2),
          trailer: makeTrailer(2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.entries.size).toBe(2);
  expect(result.value.mergedXRef.entries.has(ObjectNumber.of(1))).toBe(true);
  expect(result.value.mergedXRef.entries.has(ObjectNumber.of(2))).toBe(true);
});

test("size は全テーブルの最大値を採用", async () => {
  const xrefOffset = 300;
  const objectNumber = 3;
  const objectOffset = 30;
  const xrefSize = 8;
  const trailerSize = 8;
  const previousOffset = 200;
  const xrefOffset2 = 200;
  const objectOffset2 = 20;
  const xrefSize2 = 10;
  const trailerSize2 = 10;
  const previousOffset2 = 50;
  const xrefOffset3 = 50;
  const objectOffset3 = 10;
  const xrefSize3 = 5;
  const trailerSize3 = 5;
  const byteOffset = 300;
  const expectedSize = 10;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[objectNumber, usedEntry(objectOffset)]], xrefSize),
          trailer: makeTrailer(trailerSize, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[2, usedEntry(objectOffset2)]], xrefSize2),
          trailer: makeTrailer(trailerSize2, previousOffset2),
        },
      ],
      [
        xrefOffset3,
        {
          xref: makeXRef([[1, usedEntry(objectOffset3)]], xrefSize3),
          trailer: makeTrailer(trailerSize3),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.size).toBe(expectedSize);
});

test("latestTrailer は最新トレイラをベースにし、size のみ mergedXRef.size で上書き", async () => {
  const objectNumber = 99;
  const xrefOffset = 300;
  const objectOffset = 20;
  const xrefSize = 5;
  const tokenOffset = 50;
  const xrefOffset2 = 50;
  const objectOffset2 = 10;
  const xrefSize2 = 20;
  const trailerSize = 20;
  const byteOffset = 300;
  const expectedSize = 20;

  const newRoot = {
    objectNumber: ObjectNumber.of(objectNumber),
    generationNumber: GenerationNumber.of(0),
  };
  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[2, usedEntry(objectOffset)]], xrefSize),
          trailer: { root: newRoot, size: 5, prev: ByteOffset.of(tokenOffset) },
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[1, usedEntry(objectOffset2)]], xrefSize2),
          trailer: makeTrailer(trailerSize),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.latestTrailer.root).toEqual(newRoot);
  expect(result.value.latestTrailer.size).toBe(expectedSize);
  expect(result.value.mergedXRef.size).toBe(expectedSize);
});

test("空のxrefテーブル（entries が空の Map）のマージ", async () => {
  const xrefOffset = 500;
  const byteOffset = 500;

  const callback = callbackFromMap(
    stubMap([[xrefOffset, { xref: makeXRef([], 0), trailer: makeTrailer(0) }]]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.entries.size).toBe(0);
  expect(result.value.mergedXRef.size).toBe(0);
});

test("latestTrailer.size が mergedXRef.size（全テーブルの最大値）に正規化されている", async () => {
  const xrefOffset = 500;
  const objectOffset = 20;
  const xrefSize = 3;
  const trailerSize = 3;
  const previousOffset = 100;
  const xrefOffset2 = 100;
  const objectOffset2 = 10;
  const xrefSize2 = 50;
  const trailerSize2 = 50;
  const byteOffset = 500;
  const expectedSize = 50;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[2, usedEntry(objectOffset)]], xrefSize),
          trailer: makeTrailer(trailerSize, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[1, usedEntry(objectOffset2)]], xrefSize2),
          trailer: makeTrailer(trailerSize2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(result.ok);
  expect(result.value.mergedXRef.size).toBe(expectedSize);
  expect(result.value.latestTrailer.size).toBe(expectedSize);
});
