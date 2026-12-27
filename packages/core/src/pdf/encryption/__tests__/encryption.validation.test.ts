import { expect, test } from "vitest";
import { ByteOffset } from "../../types/byte-offset/index";
import { StandardAlgorithm } from "../index";
import { parseEncryption, standardEntries } from "./encryption.test.helpers";

const version4 = 4;
const revision4 = 4;
const version5 = 5;
const revision6 = 6;
const revision5 = 5;
const revision3 = 3;
const key40Bits = 40;
const key48Bits = 48;
const key128Bits = 128;
const belowMinimumBits = 32;
const unalignedBits = 44;
const aboveMaximumBits = 132;
const negativeBits = -8;
const key256Bits = 256;
const minSigned = -2147483648;
const signedPermissions = -4;
const maxSigned = 2147483647;
const unsignedMinusFour = 4294967292;
const maxUnsigned = 4294967295;
const belowSignedRange = -2147483649;
const aboveUnsignedRange = 4294967296;

test.each([
  ["", "/Filter"],
  ["/Filter /Standard", "/V"],
  ["/Filter /Standard /V 0", "/R"],
  ["/Filter /Standard /V 1 /R 2 /U () /P -4", "/O"],
  ["/Filter /Standard /V 1 /R 2 /O () /P -4", "/U"],
  ["/Filter /Standard /V 1 /R 2 /O () /U ()", "/P"],
  [standardEntries(version4, revision4), "/CF"],
  [standardEntries(version5, revision6, "/CF << >> /UE () /Perms ()"), "/OE"],
  [standardEntries(version5, revision5, "/CF << >> /OE () /Perms ()"), "/UE"],
  [standardEntries(version5, revision6, "/CF << >> /OE () /UE ()"), "/Perms"],
])("必須キーがない辞書 %s は %s の位置付きエラー", (entries, key) => {
  const tokenOffset = 7;

  expect(parseEncryption(entries).result).toMatchObject({
    ok: false,
    error: {
      code: "MISSING_REQUIRED_KEY",
      key,
      offset: ByteOffset.of(tokenOffset),
    },
  });
});

test.each([
  ["/Filter (Standard)", "/Filter"],
  [standardEntries(1, 2).replace("/V 1", "/V 1.0"), "/V"],
  [standardEntries(1, 2).replace("/R 2", "/R /Two"), "/R"],
  [standardEntries(1, 2).replace("/O <00FF>", "/O 4 0 R"), "/O"],
  [standardEntries(1, 2).replace("/U (user)", "/U true"), "/U"],
  [standardEntries(1, 2).replace("/P -4", "/P -4.0"), "/P"],
  [standardEntries(2, revision3, "/Length 5 0 R"), "/Length"],
  [standardEntries(1, 2, "/EncryptMetadata 5 0 R"), "/EncryptMetadata"],
  [standardEntries(version4, revision4, "/CF 5 0 R"), "/CF"],
  [
    standardEntries(version5, revision6, "/CF << >> /OE 1 /UE () /Perms ()"),
    "/OE",
  ],
])("型が異なる辞書 %s は %s のエラーで間接参照を解決しない", (entries, key) => {
  const tokenOffset = 7;

  expect(parseEncryption(entries).result).toMatchObject({
    ok: false,
    error: {
      code: "INVALID_KEY_TYPE",
      key,
      offset: ByteOffset.of(tokenOffset),
    },
  });
});

test.each([
  key40Bits,
  key48Bits,
  key128Bits,
])("可変長鍵 /Length %i ビットを受理する", (bits) => {
  expect(
    parseEncryption(standardEntries(2, revision3, `/Length ${bits}`)).result,
  ).toMatchObject({
    ok: true,
    value: { handler: { algorithm: { keyLength: bits } } },
  });
});

test.each([
  0,
  belowMinimumBits,
  unalignedBits,
  aboveMaximumBits,
  negativeBits,
  key256Bits,
])("可変長鍵 /Length %i は不正な鍵長", (bits) => {
  expect(
    parseEncryption(standardEntries(2, revision3, `/Length ${bits}`)).result,
  ).toMatchObject({
    ok: false,
    error: { code: "INVALID_KEY_LENGTH", key: "/Length" },
  });
});

test.each([
  [1, 2, "/Length /Ignored", key40Bits],
  [1, revision3, "/Length 128", key40Bits],
  [2, revision3, "", key40Bits],
  [version4, revision4, "/CF << >>", key40Bits],
  [
    version5,
    revision6,
    "/CF << >> /OE () /UE () /Perms () /Length 5 0 R",
    key256Bits,
  ],
])("/V %i /R %i のファイル鍵長は %s から %i ビットになる", (v, r, extra, bits) => {
  const { result } = parseEncryption(standardEntries(v, r, extra));

  expect(result.ok).toBe(true);

  if (!result.ok) {
    return;
  }

  expect(result.value.type).toBe("Standard");

  if (result.value.type !== "Standard") {
    return;
  }

  expect(StandardAlgorithm.keyLength(result.value.handler.algorithm)).toBe(
    bits,
  );
});

test.each([
  [minSigned, minSigned],
  [signedPermissions, signedPermissions],
  [0, 0],
  [maxSigned, maxSigned],
  [unsignedMinusFour, signedPermissions],
  [maxUnsigned, -1],
])("/P %i は符号付きビットパターン %i として保持する", (input, bits) => {
  expect(
    parseEncryption(standardEntries(1, 2).replace("/P -4", `/P ${input}`))
      .result,
  ).toMatchObject({ ok: true, value: { handler: { permissions: { bits } } } });
});

test.each([
  belowSignedRange,
  aboveUnsignedRange,
])("/P %i が32ビットに収まらなければエラー", (input) => {
  const tokenOffset = 7;

  expect(
    parseEncryption(standardEntries(1, 2).replace("/P -4", `/P ${input}`))
      .result,
  ).toMatchObject({
    ok: false,
    error: {
      code: "INVALID_PERMISSIONS",
      key: "/P",
      offset: ByteOffset.of(tokenOffset),
    },
  });
});

test("対応済み辞書のキーも未知のキーも変更しない", () => {
  const entries = standardEntries(
    version4,
    revision4,
    "/CF << /StdCF << /CFM /AESV2 /Length 16 >> >> /StmF /StdCF /Custom 5 0 R",
  );
  const { raw } = parseEncryption(entries);

  expect([...raw.entries.keys()]).toEqual([
    "Filter",
    "V",
    "R",
    "O",
    "U",
    "P",
    "CF",
    "StmF",
    "Custom",
  ]);

  expect(raw.entries.get("CF")).toMatchObject({
    entries: new Map([
      [
        "StdCF",
        {
          type: "dictionary",
          entries: new Map([
            ["CFM", { type: "name", value: "AESV2" }],
            ["Length", { type: "integer", value: 16 }],
          ]),
        },
      ],
    ]),
  });
});
