import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { createFlateDecompressor } from "../index";

test("正常なzlibデータを展開してデコード後の内容が一致する", async () => {
  // zlib.deflateSync(Buffer.from("Hello, PDF!"))
  const compressed = readHexFixture("789cf348cdc9c9d75108707153040015ab033c");
  const decompressor = createFlateDecompressor();

  const result = await decompressor.decompress(compressed);

  assert(result.ok);
  expect(new TextDecoder().decode(result.value)).toBe("Hello, PDF!");
});
