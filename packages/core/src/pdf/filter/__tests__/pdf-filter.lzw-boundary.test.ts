import { assert, expect, test } from "vitest";
import type { PdfValue } from "../../types/pdf-types/index";
import { PdfFilter } from "../index";
import { lzwFixture } from "./lzw.test.helpers";

test.each([
  0, 1,
])("EarlyChange=%i で9→10→11→12ビットの境界を展開する", async (earlyChange) => {
  const clearCode = 256;
  const literalCount = 255;
  const literalA = 65;
  const tenBitCount = 512;
  const literalB = 66;
  const elevenBitCount = 1024;
  const literalC = 67;
  const literalD = 68;
  const endCode = 257;

  const data = lzwFixture([
    {
      width: 9,
      codes: [
        clearCode,
        ...Array<number>(literalCount - earlyChange).fill(literalA),
      ],
    },
    { width: 10, codes: Array<number>(tenBitCount).fill(literalB) },
    { width: 11, codes: Array<number>(elevenBitCount).fill(literalC) },
    { width: 12, codes: [literalD, endCode] },
  ]);
  const result = await PdfFilter.decode(data, "LZWDecode", {
    decodeParms: new Map<string, PdfValue>([
      ["EarlyChange", { type: "integer", value: earlyChange }],
    ]),
  });
  assert(result.ok);
  const expected = `${"A".repeat(literalCount - earlyChange)}${"B".repeat(tenBitCount)}${"C".repeat(elevenBitCount)}D`;
  expect(new TextDecoder().decode(result.value)).toBe(expected);
});

test("EarlyChange の省略時は1のタイミングでコード幅を拡張する", async () => {
  const clearCode = 256;
  const nineBitCount = 254;
  const literalA = 65;
  const literalB = 66;
  const endCode = 257;

  const data = lzwFixture([
    {
      width: 9,
      codes: [clearCode, ...Array<number>(nineBitCount).fill(literalA)],
    },
    { width: 10, codes: [literalB, endCode] },
  ]);
  const result = await PdfFilter.decode(data, "LZWDecode");
  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe(
    `${"A".repeat(nineBitCount)}B`,
  );
});

test.each([
  0, 1,
])("EarlyChange=%i で辞書満杯後も12ビットで既存コードを参照できる", async (earlyChange) => {
  const clearCode = 256;
  const literalCount = 255;
  const literalA = 65;
  const tenBitCount = 512;
  const elevenBitCount = 1024;
  const twelveBitCount = 2048;
  const lastDictionaryCode = 4095;
  const literalB = 66;
  const firstDictionaryCode = 258;
  const endCode = 257;
  const repeatCount = 3841;

  const data = lzwFixture([
    {
      width: 9,
      codes: [
        clearCode,
        ...Array<number>(literalCount - earlyChange).fill(literalA),
      ],
    },
    { width: 10, codes: Array<number>(tenBitCount).fill(literalA) },
    { width: 11, codes: Array<number>(elevenBitCount).fill(literalA) },
    {
      width: 12,
      codes: [
        ...Array<number>(twelveBitCount + earlyChange).fill(literalA),
        lastDictionaryCode,
        literalB,
        firstDictionaryCode,
        endCode,
      ],
    },
  ]);
  const result = await PdfFilter.decode(data, "LZWDecode", {
    decodeParms: new Map<string, PdfValue>([
      ["EarlyChange", { type: "integer", value: earlyChange }],
    ]),
  });
  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe(
    `${"A".repeat(repeatCount)}BAA`,
  );
});

test("12ビットの ClearTable 後は辞書を破棄して9ビットから再開する", async () => {
  const clearCode = 256;
  const nineBitCount = 254;
  const literalA = 65;
  const tenBitCount = 512;
  const elevenBitCount = 1024;
  const literalB = 66;
  const firstDictionaryCode = 258;
  const endCode = 257;
  const repeatCount = 1790;

  const data = lzwFixture([
    {
      width: 9,
      codes: [clearCode, ...Array<number>(nineBitCount).fill(literalA)],
    },
    { width: 10, codes: Array<number>(tenBitCount).fill(literalA) },
    { width: 11, codes: Array<number>(elevenBitCount).fill(literalA) },
    { width: 12, codes: [clearCode] },
    { width: 9, codes: [clearCode, literalB, firstDictionaryCode, endCode] },
  ]);
  const result = await PdfFilter.decode(data, "LZWDecode");
  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe(
    `${"A".repeat(repeatCount)}BBB`,
  );
});

test("連続する未登録コードを最長の辞書項目まで復元できる", async () => {
  const clearCode = 256;
  const literalA = 65;
  const firstDictionaryCode = 258;
  const lastNineBitCode = 511;
  const lastTenBitCode = 1023;
  const lastElevenBitCode = 2047;
  const lastDictionaryCode = 4095;
  const endCode = 257;
  const dictionaryEntries = 3839;
  const sequenceLength = 3840;
  const capitalA = 65;

  const data = lzwFixture([
    {
      width: 9,
      codes: [
        clearCode,
        literalA,
        ...Array.from(
          { length: 253 },
          (_, index) => firstDictionaryCode + index,
        ),
      ],
    },
    {
      width: 10,
      codes: Array.from({ length: 512 }, (_, index) => lastNineBitCode + index),
    },
    {
      width: 11,
      codes: Array.from({ length: 1024 }, (_, index) => lastTenBitCode + index),
    },
    {
      width: 12,
      codes: [
        ...Array.from(
          { length: 2049 },
          (_, index) => lastElevenBitCode + index,
        ),
        lastDictionaryCode,
        endCode,
      ],
    },
  ]);
  const result = await PdfFilter.decode(data, "LZWDecode");
  assert(result.ok);
  expect(result.value.length).toBe(
    (dictionaryEntries * sequenceLength) / 2 + dictionaryEntries,
  );
  expect(result.value.every((byte) => byte === capitalA)).toBe(true);
});
