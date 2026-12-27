import { assert, expect, test } from "vitest";
import type { PdfError } from "../../../pdf/errors/index";
import { ByteOffset } from "../../../pdf/types/byte-offset/index";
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

test("循環参照検出: 2つのxrefが互いのオフセットを /Prev で参照 -> XREF_PREV_CHAIN_CYCLE", async () => {
  const xrefOffset = 100;
  const objectOffset = 10;
  const previousOffset = 200;
  const xrefOffset2 = 200;
  const objectOffset2 = 20;
  const xrefSize = 3;
  const trailerSize = 3;
  const previousOffset2 = 100;
  const byteOffset = 100;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[1, usedEntry(objectOffset)]], 2),
          trailer: makeTrailer(2, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[2, usedEntry(objectOffset2)]], xrefSize),
          trailer: makeTrailer(trailerSize, previousOffset2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(!result.ok);
  expect(result.error.code).toBe("XREF_PREV_CHAIN_CYCLE");
});

test("自己参照検出: /Prev が自分自身のオフセットを指す -> XREF_PREV_CHAIN_CYCLE", async () => {
  const xrefOffset = 100;
  const objectOffset = 10;
  const previousOffset = 100;
  const byteOffset = 100;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[1, usedEntry(objectOffset)]], 2),
          trailer: makeTrailer(2, previousOffset),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(!result.ok);
  expect(result.error.code).toBe("XREF_PREV_CHAIN_CYCLE");
});

test("深さ制限超過: maxDepth を超えるチェーン -> XREF_PREV_CHAIN_TOO_DEEP", async () => {
  let counter = 0;
  const callback: ParseCallback = async (_offset: ByteOffset) => {
    const iterationCount = 100;
    const offsetStep = 1000;

    counter++;
    const xref = makeXRef(
      [[counter, usedEntry(counter * iterationCount)]],
      counter + 1,
    );
    const trailer = makeTrailer(counter + 1, counter * offsetStep);
    return ok({ xref, trailer });
  };

  const result = await mergeXRefChain(ByteOffset.of(0), callback, {
    maxDepth: 2,
  });

  assert(!result.ok);
  expect(result.error.code).toBe("XREF_PREV_CHAIN_TOO_DEEP");
});

test("循環と深度上限到達が同時に起きる場合、深度制限より循環検出が優先される", async () => {
  const xrefOffset = 100;
  const objectOffset = 10;
  const previousOffset = 200;
  const xrefOffset2 = 200;
  const objectOffset2 = 20;
  const xrefSize = 3;
  const trailerSize = 3;
  const previousOffset2 = 100;
  const byteOffset = 100;

  const callback = callbackFromMap(
    stubMap([
      [
        xrefOffset,
        {
          xref: makeXRef([[1, usedEntry(objectOffset)]], 2),
          trailer: makeTrailer(2, previousOffset),
        },
      ],
      [
        xrefOffset2,
        {
          xref: makeXRef([[2, usedEntry(objectOffset2)]], xrefSize),
          trailer: makeTrailer(trailerSize, previousOffset2),
        },
      ],
    ]),
  );

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback, {
    maxDepth: 2,
  });

  assert(!result.ok);
  expect(result.error.code).toBe("XREF_PREV_CHAIN_CYCLE");
});

test("コールバックエラー透過: parseCallback が Err を返した場合、そのエラーがそのまま返る", async () => {
  const tokenOffset = 42;
  const byteOffset = 500;

  const callback: ParseCallback = async (_offset: ByteOffset) =>
    err({
      code: "XREF_TABLE_INVALID",
      message: "parse failed",
      offset: ByteOffset.of(tokenOffset),
    });

  const result = await mergeXRefChain(ByteOffset.of(byteOffset), callback);

  assert(!result.ok);
  expect(result.error.code).toBe("XREF_TABLE_INVALID");
  expect(result.error.message).toBe("parse failed");
});
