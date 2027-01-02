import { expect, test } from "vitest";
import { PasswordRoles } from "../index";
import { derive, expected, r5 } from "./aes256-file-key.test.helpers";

test.each([
  [PasswordRoles.User, "user-r5", "/OE"],
  [PasswordRoles.Owner, "owner-r5", "/UE"],
] as const)("R5 の %s は未使用の暗号化鍵が空でも同じ鍵を得る", (role, password, unused) => {
  const partial = r5.replace(new RegExp(`${unused} <[^>]+>`), `${unused} <>`);

  expect(derive(r5, role, password)).toEqual({ ok: true, value: expected });
  expect(derive(partial, role, password)).toEqual({
    ok: true,
    value: expected,
  });
});

test("UTF-8 の127バイト目が「界」の途中でもそこまでを含める", () => {
  const source = r5
    .replace(
      /\/U <[^>]+>/,
      "/U <1a732e8fd657e5944aeb12cf9b1d7cf51e4cdc39cfd255a140f38dabf395ddf231323334353637386162636465666768>",
    )
    .replace(
      /\/UE <[^>]+>/,
      "/UE <f1118deb311faa1da160badfd5bcb5618903fad0e04e16ce4cd9c178e6745edf>",
    );
  const prefixBytes = 125;
  const prefix = "a".repeat(prefixBytes);

  expect(derive(source, PasswordRoles.User, `${prefix}界suffix`)).toEqual({
    ok: true,
    value: expected,
  });
  expect(derive(source, PasswordRoles.User, prefix)).toEqual({
    ok: false,
    error: { code: "INCORRECT_PASSWORD" },
  });
});

test("権限の符号なし表記と /Perms の末尾4バイトの違いを許す", () => {
  const source = r5
    .replace("-2056", "4294965240")
    .replace(/\/Perms <[^>]+>/, "/Perms <0adb76072eadb8c96f0afd0b8d95f636>");

  expect(derive(source, PasswordRoles.User, "user-r5")).toEqual({
    ok: true,
    value: expected,
  });
});
