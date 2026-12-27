import { assert } from "vitest";

const HEXADECIMAL_RADIX = 16;

export function readHexFixture(hex: string): Uint8Array {
  assert(
    /^(?:[0-9a-f]{2})*$/i.test(hex),
    "テストベクタはバイト単位の16進数で書く",
  );

  return Uint8Array.from(hex.match(/../g) ?? [], (byte) =>
    Number.parseInt(byte, HEXADECIMAL_RADIX),
  );
}
