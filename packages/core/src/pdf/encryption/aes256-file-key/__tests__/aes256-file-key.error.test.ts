import { expect, test } from "vitest";
import { PasswordRoles } from "../index";
import { derive, r5 } from "./aes256-file-key.test.helpers";

const { User, Owner } = PasswordRoles;
const valueBytes = 48;
const keyBytes = 32;
const blockBytes = 16;

test.each([
  [User, "U", valueBytes],
  [Owner, "U", valueBytes],
  [Owner, "O", valueBytes],
  [User, "UE", keyBytes],
  [Owner, "OE", keyBytes],
  [User, "Perms", blockBytes],
] as const)("%s の /%s の過不足をパスワード照合より先に報告する", (role, key, length) => {
  for (const actual of [length - 1, length + 1]) {
    const source = r5.replace(
      new RegExp(`/${key} <[^>]+>`),
      `/${key} <${"00".repeat(actual)}>`,
    );

    expect(derive(source, role, "wrong")).toEqual({
      ok: false,
      error: { code: "INVALID_LENGTH", key, actual },
    });
  }
});

test.each([
  [r5, User, "owner-r5"],
  [r5, Owner, "user-r5"],
  [r5.replace("711700af>", "711700ae>"), Owner, "owner-r5"],
  [r5.replace("-2056", "-4"), User, "wrong"],
] as const)("指定した役割で検証値が違えば権限照合へ進まない (#%#)", (source, role, password) => {
  expect(derive(source, role, password)).toEqual({
    ok: false,
    error: { code: "INCORRECT_PASSWORD" },
  });
});

test.each([
  ["権限", r5.replace("-2056", "-4")],
  ["メタデータ", r5.replace("false", "true")],
  [
    "予約領域",
    r5.replace(/\/Perms <[^>]+>/, "/Perms <0d12c1913d02751b18b15f21c1ba32b3>"),
  ],
  [
    "adb",
    r5.replace(/\/Perms <[^>]+>/, "/Perms <32e60d2fa5f460d1c24e88afc93b05ae>"),
  ],
  ["暗号化鍵", r5.replace(/\/UE <[^>]+>/, `/UE <${"00".repeat(keyBytes)}>`)],
])("%s の不一致で候補鍵を返さない", (_, source) => {
  expect(derive(source, User, "user-r5")).toEqual({
    ok: false,
    error: { code: "INVALID_PERMISSIONS" },
  });
});

test("旧形式には Algorithm 2.A を適用しない", () => {
  const source = "/Filter /Standard /V 1 /R 2 /P -4 /O () /U ()";

  expect(derive(source, User, "")).toEqual({
    ok: false,
    error: { code: "UNSUPPORTED_REVISION" },
  });
});
