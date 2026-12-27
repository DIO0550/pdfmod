import type { Brand } from "../../../utils/brand/index";
import type { Option } from "../../../utils/option/index";
import { err, ok, type Result } from "../../../utils/result/index";
import { Md5 } from "../crypto/index";
import type { StandardSecurityHandler } from "../standard-security-handler/index";

const BITS_PER_BYTE = 8;
const OWNER_KEY_BYTES = 32;
const PERMISSION_BYTES = 4;
const CLEAR_METADATA_BYTES = 4;
const ALL_BITS_SET = 0xff;
const REHASH_COUNT = 50;

// ISO 32000-1 §7.6.3.3 Algorithm 2 の標準パディング列。
const PASSWORD_PADDING = Uint8Array.from(
  `28 BF 4E 5E 4E 75 8A 41 64 00 4E 56 FF FA 01 08
   2E 2E 00 B6 D0 68 3E 80 2F 0C A9 FE 64 53 69 7A`.split(/\s+/),
  (byte) => Number(`0x${byte}`),
);

declare const LegacyFileKeyBrand: unique symbol;

/** R2〜R4 で導出した5〜16バイトの鍵。利用者パスワードの照合は別途必要。 */
export type LegacyFileKey = Brand<Uint8Array, typeof LegacyFileKeyBrand>;

export type LegacyFileKeyError =
  | { readonly code: "UNSUPPORTED_REVISION" }
  | { readonly code: "MISSING_FILE_ID" }
  | { readonly code: "INVALID_OWNER_KEY_LENGTH"; readonly actual: number };

type FileId = readonly [permanent: Uint8Array, changing: Uint8Array];

/** 先頭32バイトだけを使い、不足分を規定列の先頭から補う。 */
function padPassword(password: Uint8Array): Uint8Array {
  const padded = new Uint8Array(PASSWORD_PADDING.length);
  const prefix = password.subarray(0, padded.length);

  padded.set(prefix);
  padded.set(
    PASSWORD_PADDING.subarray(0, padded.length - prefix.length),
    prefix.length,
  );

  return padded;
}

export const LegacyFileKey = {
  /**
   * Algorithm 2 の入力を辞書の鍵長に合わせて処理する。
   * @param handler 解析済みの標準セキュリティハンドラ。
   * @param password 文字コード変換済みの利用者パスワード。
   * @param fileId トレイラの /ID。更新時に変わる第2要素は使わない。
   * @returns 未認証のファイル暗号鍵、または導出できない理由。
   */
  derive(
    handler: StandardSecurityHandler,
    password: Uint8Array,
    fileId: Option<FileId>,
  ): Result<LegacyFileKey, LegacyFileKeyError> {
    const { algorithm, ownerKey, permissions, encryptMetadata } = handler;

    if (algorithm.kind === "V5R5" || algorithm.kind === "V5R6") {
      return err({ code: "UNSUPPORTED_REVISION" });
    }

    if (!fileId.some) {
      return err({ code: "MISSING_FILE_ID" });
    }

    if (ownerKey.length !== OWNER_KEY_BYTES) {
      return err({ code: "INVALID_OWNER_KEY_LENGTH", actual: ownerKey.length });
    }

    const [permanent] = fileId.value;
    const clearMetadata = algorithm.kind === "V4R4" && !encryptMetadata;
    const suffixBytes = clearMetadata ? CLEAR_METADATA_BYTES : 0;
    const padded = padPassword(password);
    const permissionsOffset = padded.length + ownerKey.length;
    const idOffset = permissionsOffset + PERMISSION_BYTES;
    const input = new Uint8Array(idOffset + permanent.length + suffixBytes);

    input.set(padded);
    input.set(ownerKey, padded.length);
    new DataView(input.buffer).setInt32(
      permissionsOffset,
      permissions.bits,
      true,
    );
    input.set(permanent, idOffset);
    input.fill(ALL_BITS_SET, idOffset + permanent.length);

    const keyBytes = algorithm.keyLength / BITS_PER_BYTE;
    const rounds = algorithm.kind === "V1R2" ? 0 : REHASH_COUNT;
    let digest = Md5.digest(input);

    // 短い鍵では各回の入力も鍵長に制限する。最後だけ切り詰めると別の鍵になる。
    for (let round = 0; round < rounds; round += 1) {
      digest = Md5.digest(digest.subarray(0, keyBytes));
    }

    return ok(digest.slice(0, keyBytes) as LegacyFileKey);
  },
} as const;
