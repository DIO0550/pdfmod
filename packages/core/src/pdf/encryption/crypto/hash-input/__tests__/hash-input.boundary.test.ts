import { expect, test } from "vitest";
import { HashInput } from "../index";

// 長さ欄が同じブロックに収まる最大の入力と、次のブロックに移る最小の入力。
const layouts = [
  { name: "MD5", layout: HashInput.Md5, width: 64, fits: 55, spills: 56 },
  {
    name: "SHA-256",
    layout: HashInput.Sha256,
    width: 64,
    fits: 55,
    spills: 56,
  },
  {
    name: "SHA-512",
    layout: HashInput.Sha512,
    width: 128,
    fits: 111,
    spills: 112,
  },
];

function collectBlocks(
  bytes: Uint8Array,
  layout: Parameters<typeof HashInput.forEachBlock>[1],
): Uint8Array[] {
  const blocks: Uint8Array[] = [];

  HashInput.forEachBlock(bytes, layout, (input, offset) => {
    const block = new Uint8Array(
      input.buffer,
      input.byteOffset + offset,
      layout.blockBytes,
    );
    blocks.push(block.slice());
  });

  return blocks;
}

test.each(layouts)("$name は長さ欄が収まれば1ブロックだけを渡す", ({
  layout,
  width,
  fits,
}) => {
  const blocks = collectBlocks(new Uint8Array(fits), layout);

  expect(blocks.map((block) => block.length)).toEqual([width]);
});

test.each(layouts)("$name は長さ欄が収まらなければ2ブロックを渡す", ({
  layout,
  width,
  spills,
}) => {
  const blocks = collectBlocks(new Uint8Array(spills), layout);

  expect(blocks.map((block) => block.length)).toEqual([width, width]);
});

const oneByteLayouts = [
  { name: "MD5", layout: HashInput.Md5, width: 64, lengthByte: 56 },
  { name: "SHA-256", layout: HashInput.Sha256, width: 64, lengthByte: 63 },
  { name: "SHA-512", layout: HashInput.Sha512, width: 128, lengthByte: 127 },
];

test.each(oneByteLayouts)("$name は終端印とビット長を規定の位置に書く", ({
  layout,
  width,
  lengthByte,
}) => {
  const asciiA = 0x61;
  const endOfMessage = 0x80;
  const oneByteInBits = 8;
  const expected = new Uint8Array(width);
  expected[0] = asciiA;
  expected[1] = endOfMessage;
  expected[lengthByte] = oneByteInBits;

  const blocks = collectBlocks(Uint8Array.of(asciiA), layout);

  expect(blocks).toEqual([expected]);
});

test("部分ビューで渡された完全なブロックは指定された範囲だけを渡す", () => {
  const blockWidth = 64;
  const payload = 0x41;
  const source = new Uint8Array(blockWidth + 2);
  const input = source.subarray(1, 1 + blockWidth);
  input.fill(payload);

  const [first] = collectBlocks(input, HashInput.Sha256);

  expect(first).toEqual(new Uint8Array(blockWidth).fill(payload));
});
