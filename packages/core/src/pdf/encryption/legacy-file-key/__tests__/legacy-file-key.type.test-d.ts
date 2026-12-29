import { expectTypeOf, test } from "vitest";
import type { OwnerKey, UserKey } from "../../password-keys/index";
import type { LegacyFileKey } from "../index";

test("生のバイト列や辞書の /O・/U は導出済みの鍵として扱えない", () => {
  expectTypeOf<Uint8Array>().not.toExtend<LegacyFileKey>();
  expectTypeOf<OwnerKey>().not.toExtend<LegacyFileKey>();
  expectTypeOf<UserKey>().not.toExtend<LegacyFileKey>();
});
