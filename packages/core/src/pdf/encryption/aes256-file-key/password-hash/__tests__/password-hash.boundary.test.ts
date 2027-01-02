import { expect, test } from "vitest";
import { readHexFixture as hex } from "../../../../../__tests__/fixtures/index";
import { PasswordHash } from "../index";

test("R6 の64回目の末尾が32ならその回で終了する", () => {
  const input = PasswordHash.create({
    revision: "V5R6",
    preparedPassword: "",
    userSuffix: new Uint8Array(),
  });

  const digest = PasswordHash.digest(input, hex("000000000000001e"));

  // Rust の vectors.rs と同じ pypdf の期待値。
  expect(digest).toEqual({
    ok: true,
    value: hex(
      "2206fe567cecbcaf9a588c712b183b0a3bc426879cef3a7add50ec4efd2ce2d4",
    ),
  });
});

test("127バイト目から始まる4バイト文字を置換文字に変えない", () => {
  const prefixLength = 126;
  const prefix = "a".repeat(prefixLength);

  const input = PasswordHash.create({
    revision: "V5R5",
    preparedPassword: `${prefix}😀`,
    userSuffix: new Uint8Array(),
  });

  expect(input.password).toEqual(hex(`${"61".repeat(prefixLength)}f0`));
});
