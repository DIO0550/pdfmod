import { expect, test } from "vitest";
import { AesByte } from "../index";

// FIPS 197 の S-box と逆 S-box。先頭、中間、末尾を独立した既知値と比較する。
const substitutions = [
  { original: 0x00, substituted: 0x63 },
  { original: 0x53, substituted: 0xed },
  { original: 0xff, substituted: 0x16 },
];

test.each(substitutions)("バイト $original を規格の置換値に変換する", ({
  original,
  substituted,
}) => {
  expect(AesByte.substitute(original)).toBe(substituted);
});

test.each(substitutions)("置換値 $substituted から元のバイトに戻す", ({
  original,
  substituted,
}) => {
  expect(AesByte.inverseSubstitute(substituted)).toBe(original);
});

test("最上位ビットが立っていなければ有限体での2倍は左シフトになる", () => {
  const highestUnreducedByte = 0x7f;
  const doubledByte = 0xfe;

  expect(AesByte.double(highestUnreducedByte)).toBe(doubledByte);
});

test("最上位ビットが立つ境界では有限体の多項式で還元する", () => {
  const firstReducedByte = 0x80;
  const reducedByte = 0x1b;

  expect(AesByte.double(firstReducedByte)).toBe(reducedByte);
});
