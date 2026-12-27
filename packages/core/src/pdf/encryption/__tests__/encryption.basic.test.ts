import { expect, test } from "vitest";
import { readHexFixture } from "../../../__tests__/fixtures/index";
import { parseEncryption, standardEntries } from "./encryption.test.helpers";

const revision3 = 3;
const version4 = 4;
const revision4 = 4;
const version5 = 5;
const revision5 = 5;
const revision6 = 6;
const version3 = 3;
const version6 = 6;
const key40Bits = 40;
const key256Bits = 256;

test.each([
  [1, 2, "V1R2", ""],
  [1, revision3, "V1R3", ""],
  [2, revision3, "V2R3", ""],
  [version4, revision4, "V4R4", "/CF << >>"],
  [
    version5,
    revision5,
    "V5R5",
    "/CF << >> /OE (owner) /UE (user) /Perms (perms)",
  ],
  [
    version5,
    revision6,
    "V5R6",
    "/CF << >> /OE (owner) /UE (user) /Perms (perms)",
  ],
])("/V %i /R %i は %s として表現される", (v, r, kind, extra) => {
  const { result } = parseEncryption(standardEntries(v, r, extra));

  expect(result).toMatchObject({
    ok: true,
    value: { type: "Standard", handler: { algorithm: { kind } } },
  });
});

test("/O と /U は文字列デコードせず元のバイト列を保持する", () => {
  const { result } = parseEncryption(standardEntries(1, 2));

  expect(result).toMatchObject({
    ok: true,
    value: {
      handler: {
        ownerKey: readHexFixture("00ff"),
        userKey: new TextEncoder().encode("user"),
      },
    },
  });
});

test("/R 6 の /OE /UE /Perms は長さを検証せず保持する", () => {
  const { result } = parseEncryption(
    standardEntries(
      version5,
      revision6,
      "/CF << >> /OE <00> /UE <01> /Perms <02>",
    ),
  );

  expect(result).toMatchObject({
    ok: true,
    value: {
      handler: {
        algorithm: {
          keys: {
            ownerEncryptedKey: new Uint8Array([0]),
            userEncryptedKey: new Uint8Array([1]),
            perms: new Uint8Array([2]),
          },
        },
      },
    },
  });
});

test.each([
  "/Adobe.PubSec /Recipients [(opaque)]",
  "/Custom /Something 5 0 R",
])("未対応ハンドラ %s は欠損なく生辞書を保持する", (filter) => {
  const { result, raw } = parseEncryption(`/Filter ${filter}`);

  expect(result).toMatchObject({
    ok: true,
    value: { type: "Unsupported", raw },
  });

  if (result.ok && result.value.type === "Unsupported") {
    expect(result.value.raw).toBe(raw);
  }
});

test.each([
  [0, 2],
  [version3, revision3],
  [1, revision6],
  [2, 2],
  [version4, revision3],
  [version5, revision4],
  [version6, revision6],
  [-1, 2],
])("未対応 /V %i /R %i は Standard にせず生辞書を保持する", (v, r) => {
  const { result, raw } = parseEncryption(
    `/Filter /Standard /V ${v} /R ${r} /Custom (keep)`,
  );

  expect(result).toEqual({
    ok: true,
    value: { type: "Unsupported", filter: "Standard", raw },
  });
});

test.each([true, false])("/EncryptMetadata %s を取り出す", (flag) => {
  const { result } = parseEncryption(
    standardEntries(1, 2, `/EncryptMetadata ${flag}`),
  );

  expect(result).toMatchObject({
    ok: true,
    value: { handler: { encryptMetadata: flag } },
  });
});

test("/EncryptMetadata の既定値は true", () => {
  expect(parseEncryption(standardEntries(1, 2)).result).toMatchObject({
    ok: true,
    value: { handler: { encryptMetadata: true } },
  });
});

test.each([
  [1, 2, key40Bits, ""],
  [1, revision3, key40Bits, ""],
  [version5, revision5, key256Bits, "/CF << >> /OE (o) /UE (u) /Perms (p)"],
  [version5, revision6, key256Bits, "/CF << >> /OE (o) /UE (u) /Perms (p)"],
])("/V %i /R %i の固定鍵長 %i を型化した値に保持する", (v, r, keyLength, extra) => {
  const { result } = parseEncryption(
    standardEntries(v, r, `${extra} /Length 128`),
  );

  expect(result).toMatchObject({
    ok: true,
    value: { handler: { algorithm: { keyLength } } },
  });
});
