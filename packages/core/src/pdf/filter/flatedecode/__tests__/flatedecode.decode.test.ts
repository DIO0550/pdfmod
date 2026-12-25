import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { decompressFlate } from "../index";

test("zlib圧縮された短いバイト列を正しく展開する", async () => {
  // zlib.deflateSync(Buffer.from("Hello, PDF!"))
  const compressed = readHexFixture("789cf348cdc9c9d75108707153040015ab033c");
  const result = await decompressFlate(compressed);
  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe("Hello, PDF!");
});

test("zlib圧縮された空データを展開すると空のUint8Arrayを返す", async () => {
  // zlib.deflateSync(Buffer.from(""))
  const compressed = readHexFixture("789c030000000001");
  const result = await decompressFlate(compressed);
  assert(result.ok);
  expect(result.value).toBeInstanceOf(Uint8Array);
  expect(result.value.length).toBe(0);
});

test("複数回展開しても同じ結果を返す（冪等性）", async () => {
  const compressed = readHexFixture("789cf348cdc9c9d75108707153040015ab033c");
  const result1 = await decompressFlate(compressed);
  const result2 = await decompressFlate(compressed);
  assert(result1.ok);
  assert(result2.ok);
  expect(result1.value).toEqual(result2.value);
});

test("大きなデータ（数KB）の展開が正常に動作する", async () => {
  const expectedLength = 4096;
  const capitalB = 0x42;

  // zlib.deflateSync(Buffer.alloc(4096, 0x42))
  const compressed = readHexFixture(
    "789cedc1010d000000c2a06eef1fca1e0e28000000e0dd000f3c203d",
  );
  const result = await decompressFlate(compressed);
  assert(result.ok);
  expect(result.value.length).toBe(expectedLength);
  expect(result.value.every((b) => b === capitalB)).toBe(true);
});
