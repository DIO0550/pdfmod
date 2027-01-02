import { assert } from "vitest";
import { readHexFixture as hex } from "../../../../__tests__/fixtures/index";
import { parseEncryption } from "../../__tests__/encryption.test.helpers";
import { Aes256FileKey, type PasswordRole } from "../index";

// Rust の aes256_key/tests.rs と同じ qpdf の辞書と期待値。
export const r5 = `/Filter /Standard /V 5 /R 5 /Length 256 /P -2056 /EncryptMetadata false
    /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV3 /Length 32 >> >> /StmF /StdCF /StrF /StdCF
    /U <3916d3759dc2e10a5713cbd17c7f9c877e32aae8341dc9f7784bac7dfcc444ba926cf53fe6a56fc5241068d1711700af>
    /O <db08eb04752944359416b3fae79e6bda6f0fc1674a1816cde5112ecd2d6e5b260a29246108d326fecf659d0b1a349b71>
    /UE <1bb756cf4e964ac65b7c1430f5c04b4ceffdc61106b03427414234a0b25c949a>
    /OE <185bf096b62bbeca3b023d7d7b79aed578b5492687359f76bd668da0707ff883>
    /Perms <73af477cf207fda06ad72737763c4729>`;
export const expected = hex(
  "457a1b5a5fc04e9cbf99f66b6ae3ab7e14847f090f7e6334d6496a97d0359cc7",
);

export const derive = (
  source: string,
  role: PasswordRole,
  password: string,
): ReturnType<typeof Aes256FileKey.derive> => {
  const { result } = parseEncryption(source);
  assert(result.ok && result.value.type === "Standard");

  return Aes256FileKey.derive(result.value.handler, role, password);
};
