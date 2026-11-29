const BITS_PER_BYTE = 8n;
const END_OF_MESSAGE = 0x80;
const SHORT_BLOCK_BYTES = 64;
const LONG_BLOCK_BYTES = 128;
const LOW_LENGTH_BYTES = 8;
const LONG_LENGTH_BYTES = 16;

/** MD5 と SHA-2 が使用するブロック長とビット長欄。 */
type HashLayout =
  | {
      readonly blockBytes: typeof SHORT_BLOCK_BYTES;
      readonly lengthBytes: typeof LOW_LENGTH_BYTES;
      readonly littleEndian: boolean;
    }
  | {
      readonly blockBytes: typeof LONG_BLOCK_BYTES;
      readonly lengthBytes: typeof LONG_LENGTH_BYTES;
      readonly littleEndian: false;
    };

type ReadBlock = (input: DataView, offset: number) => void;

export const HashInput = {
  Md5: {
    blockBytes: SHORT_BLOCK_BYTES,
    lengthBytes: LOW_LENGTH_BYTES,
    littleEndian: true,
  },
  Sha256: {
    blockBytes: SHORT_BLOCK_BYTES,
    lengthBytes: LOW_LENGTH_BYTES,
    littleEndian: false,
  },
  Sha512: {
    blockBytes: LONG_BLOCK_BYTES,
    lengthBytes: LONG_LENGTH_BYTES,
    littleEndian: false,
  },

  /** 完全なブロックは入力を直接読み、終端と長さだけを最大2ブロックに補う。 */
  forEachBlock(input: Uint8Array, layout: HashLayout, read: ReadBlock): void {
    const { blockBytes, lengthBytes, littleEndian } = layout;
    const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
    const remainder = input.length % blockBytes;
    const tailOffset = input.length - remainder;

    for (let offset = 0; offset < tailOffset; offset += blockBytes) {
      read(view, offset);
    }

    const finalSize =
      Math.ceil((remainder + 1 + lengthBytes) / blockBytes) * blockBytes;
    const tail = new Uint8Array(finalSize);
    tail.set(input.subarray(tailOffset));
    tail[remainder] = END_OF_MESSAGE;

    const finalBlocks = new DataView(tail.buffer);
    // Uint8Array の長さは安全整数の範囲内なので、SHA-512 系の長さ欄の上位64ビットは 0 のまま。
    finalBlocks.setBigUint64(
      finalSize - LOW_LENGTH_BYTES,
      BigInt(input.length) * BITS_PER_BYTE,
      littleEndian,
    );

    for (let offset = 0; offset < finalSize; offset += blockBytes) {
      read(finalBlocks, offset);
    }
  },
} as const satisfies {
  readonly Md5: HashLayout;
  readonly Sha256: HashLayout;
  readonly Sha512: HashLayout;
  readonly forEachBlock: (
    input: Uint8Array,
    layout: HashLayout,
    read: ReadBlock,
  ) => void;
};
