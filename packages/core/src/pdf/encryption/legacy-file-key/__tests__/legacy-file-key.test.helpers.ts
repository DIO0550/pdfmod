import { assert } from "vitest";
import { fromNullable } from "../../../../utils/option/index";
import { parseTrailer } from "../../../../xref/trailer/parser/index";
import { ByteOffset } from "../../../types/byte-offset/index";
import { parseEncryption } from "../../__tests__/encryption.test.helpers";
import type { UserKey } from "../../password-keys/index";
import { LegacyFileKey } from "../index";

// Rust の legacy_key/tests/vectors.rs と同じ qpdf の辞書と永続 ID。
export const permanent = "31415926535897932384626433832795";
export const r2 = `/V 1 /R 2 /Length 40 /P -4
  /O <c92422687facee686e373f10b5c7d04738053152f7e2ee30e11c69ec442576ab>
  /U <b3d9fa366906ef42f354c6deb74c59075eaf334eb7c04356ba0d7f3dd8b51d0a>`;
export const r3 = `/V 2 /R 3 /Length 128 /P -4
  /O <4ee1d41e94737be19102bf7b4641e524b372b64683f2beaff9f83a4acd0dbaf9>
  /U <3af1a0bcf5545dc6dae3e61e4dbc40e10122456a91bae5134273a6db134c87c4>`;
export const fullPassword = "0123456789abcdefghijklmnopqrstuv";
export const r4 = `/V 4 /R 4 /Length 128
  /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV2 /Length 16 >> >>
  /StmF /StdCF /StrF /StdCF /P -3392 /EncryptMetadata false
  /O <0ba3835f88f90388e74e54584125ce142be0de24c6b0d37746e075b891756671>
  /U <3250600e32dc6a8eae7dc501b5ba8e520122456a91bae5134273a6db134c87c4>`;

export const derive = (
  entries: string,
  password: Uint8Array,
  id = `/ID [<${permanent}> <${permanent}>]`,
): {
  readonly key: ReturnType<typeof LegacyFileKey.derive>;
  readonly userKey: UserKey;
} => {
  const { result } = parseEncryption(`/Filter /Standard ${entries}`);
  assert(result.ok && result.value.type === "Standard");
  const { handler } = result.value;

  const trailer = parseTrailer(
    new TextEncoder().encode(
      `trailer << /Root 1 0 R /Size 6 /Encrypt 5 0 R ${id} >>`,
    ),
    ByteOffset.of(0),
  );
  assert(trailer.ok);

  const key = LegacyFileKey.derive(
    handler,
    password,
    fromNullable(trailer.value.id),
  );

  return { key, userKey: handler.userKey };
};
