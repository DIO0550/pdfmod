import { expectTypeOf, test } from "vitest";
import type {
  LegacyFileKey,
  OwnerEncryptedKey,
  UserEncryptedKey,
} from "../../index";
import type { Aes256FileKey, PasswordRole } from "../index";

test("検証済みの鍵を生バイト・旧形式・暗号文と区別する", () => {
  expectTypeOf<Uint8Array>().not.toExtend<Aes256FileKey>();
  expectTypeOf<LegacyFileKey>().not.toExtend<Aes256FileKey>();
  expectTypeOf<OwnerEncryptedKey>().not.toExtend<Aes256FileKey>();
  expectTypeOf<UserEncryptedKey>().not.toExtend<Aes256FileKey>();
  expectTypeOf<string>().not.toExtend<PasswordRole>();
});
