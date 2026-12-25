import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import type { PdfValue } from "../../../../pdf/types/index";
import { buildXRefStreamTrailerDict } from "../index";

test("/Rootと/Sizeのみの最小辞書からTrailerDictを構築する", () => {
  const expectedSize = 10;

  const dict = new Map<string, PdfValue>([
    ["Root", { type: "indirect-ref", objectNumber: 1, generationNumber: 0 }],
    ["Size", { type: "integer", value: 10 }],
  ]);
  const result = buildXRefStreamTrailerDict(dict);
  assert(result.ok);
  expect(result.value.root.objectNumber).toBe(1);
  expect(result.value.root.generationNumber).toBe(0);
  expect(result.value.size).toBe(expectedSize);
  expect(result.value.prev).toBeUndefined();
  expect(result.value.info).toBeUndefined();
  expect(result.value.id).toBeUndefined();
});

test("/Root, /Size, /Prev, /Info, /IDすべてを含む辞書からTrailerDictを構築する", () => {
  const expectedSize = 100;
  const expectedPrev = 512;

  const dict = new Map<string, PdfValue>([
    ["Root", { type: "indirect-ref", objectNumber: 1, generationNumber: 0 }],
    ["Size", { type: "integer", value: 100 }],
    ["Prev", { type: "integer", value: 512 }],
    ["Info", { type: "indirect-ref", objectNumber: 2, generationNumber: 0 }],
    [
      "ID",
      {
        type: "array",
        elements: [
          {
            type: "string",
            value: new Uint8Array([0x01, 0x02]),
            encoding: "hex" as const,
          },
          {
            type: "string",
            value: readHexFixture("0304"),
            encoding: "hex" as const,
          },
        ],
      },
    ],
  ]);
  const result = buildXRefStreamTrailerDict(dict);
  assert(result.ok);
  expect(result.value.root.objectNumber).toBe(1);
  expect(result.value.size).toBe(expectedSize);
  expect(result.value.prev).toBe(expectedPrev);
  expect(result.value.info?.objectNumber).toBe(2);
  expect(result.value.id?.[0]).toEqual(new Uint8Array([0x01, 0x02]));
  expect(result.value.id?.[1]).toEqual(readHexFixture("0304"));
});

test("/Encryptを含む辞書からencryptが間接参照として抽出される", () => {
  const dict = new Map<string, PdfValue>([
    ["Root", { type: "indirect-ref", objectNumber: 1, generationNumber: 0 }],
    ["Size", { type: "integer", value: 10 }],
    ["Encrypt", { type: "indirect-ref", objectNumber: 7, generationNumber: 0 }],
  ]);
  const result = buildXRefStreamTrailerDict(dict);
  assert(result.ok);
  expect(result.value.encrypt).toEqual({
    objectNumber: 7,
    generationNumber: 0,
  });
});
