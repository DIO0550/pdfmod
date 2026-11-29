import { expectTypeOf, test } from "vitest";
import type { Aes, Rc4 } from "../index";

test("生の鍵バイト列は、検証済みの暗号状態として渡せない", () => {
  expectTypeOf<Uint8Array>().not.toExtend<Aes>();
  expectTypeOf<Uint8Array>().not.toExtend<Rc4>();
});

test("方式が違う検証済み状態は互いに取り違えられない", () => {
  expectTypeOf<Aes>().not.toExtend<Rc4>();
  expectTypeOf<Rc4>().not.toExtend<Aes>();
});
