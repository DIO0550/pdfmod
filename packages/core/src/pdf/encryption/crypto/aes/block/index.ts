import { AesByte } from "../byte/index";
import { AES_BLOCK_BYTES, AesKeySchedule } from "../key-schedule/index";

const ROWS = 4;
const COLUMNS = 4;
const SECOND_ROW = 1;
const THIRD_ROW = 2;
const FOURTH_ROW = 3;
const FORWARD_ROW_SHIFT = 1;
const INVERSE_ROW_SHIFT = -1;

/** 1ブロックずつ処理して作業領域を再利用する AES のラウンド演算器。 */
export class AesBlock {
  readonly #schedule: AesKeySchedule;
  readonly #state = new Uint8Array(AES_BLOCK_BYTES);
  readonly #shifted = new Uint8Array(AES_BLOCK_BYTES);

  constructor(schedule: AesKeySchedule) {
    this.#schedule = schedule;
  }

  /** 戻り値のビューは次のブロックを処理するまで有効。 */
  encrypt(input: Uint8Array): Uint8Array {
    this.#state.set(input);
    this.#addRoundKey(0);

    for (let round = 1; round < this.#schedule.rounds; round += 1) {
      this.#substitute(AesByte.substitute);
      this.#shiftRows(FORWARD_ROW_SHIFT);
      this.#mixColumns();
      this.#addRoundKey(round);
    }

    this.#substitute(AesByte.substitute);
    this.#shiftRows(FORWARD_ROW_SHIFT);
    this.#addRoundKey(this.#schedule.rounds);

    return this.#state;
  }

  /** 戻り値のビューは次のブロックを処理するまで有効。 */
  decrypt(input: Uint8Array): Uint8Array {
    this.#state.set(input);
    this.#addRoundKey(this.#schedule.rounds);

    for (let round = this.#schedule.rounds - 1; round > 0; round -= 1) {
      this.#shiftRows(INVERSE_ROW_SHIFT);
      this.#substitute(AesByte.inverseSubstitute);
      this.#addRoundKey(round);
      this.#inverseMixColumns();
    }

    this.#shiftRows(INVERSE_ROW_SHIFT);
    this.#substitute(AesByte.inverseSubstitute);
    this.#addRoundKey(0);

    return this.#state;
  }

  #addRoundKey(round: number): void {
    const start = round * AES_BLOCK_BYTES;

    for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
      this.#state[index] ^= AesKeySchedule.keyByte(
        this.#schedule,
        start + index,
      );
    }
  }

  #substitute(substitution: (value: number) => number): void {
    for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
      this.#state[index] = substitution(this.#state[index]);
    }
  }

  #shiftRows(
    direction: typeof FORWARD_ROW_SHIFT | typeof INVERSE_ROW_SHIFT,
  ): void {
    for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
      const row = index % ROWS;
      const column = Math.floor(index / ROWS);
      const fromColumn = (column + COLUMNS + direction * row) % COLUMNS;
      this.#shifted[index] = this.#state[fromColumn * ROWS + row];
    }

    this.#state.set(this.#shifted);
  }

  #mixColumns(): void {
    for (let offset = 0; offset < AES_BLOCK_BYTES; offset += ROWS) {
      const a = this.#state[offset];
      const b = this.#state[offset + SECOND_ROW];
      const c = this.#state[offset + THIRD_ROW];
      const d = this.#state[offset + FOURTH_ROW];
      const sum = a ^ b ^ c ^ d;

      this.#state[offset] = a ^ sum ^ AesByte.double(a ^ b);
      this.#state[offset + SECOND_ROW] = b ^ sum ^ AesByte.double(b ^ c);
      this.#state[offset + THIRD_ROW] = c ^ sum ^ AesByte.double(c ^ d);
      this.#state[offset + FOURTH_ROW] = d ^ sum ^ AesByte.double(d ^ a);
    }
  }

  #inverseMixColumns(): void {
    // 逆行列の乗算は、対向2組を有限体で4倍して補正した後、通常の列混合に帰着できる。
    for (let offset = 0; offset < AES_BLOCK_BYTES; offset += ROWS) {
      const even = AesByte.double(
        AesByte.double(this.#state[offset] ^ this.#state[offset + THIRD_ROW]),
      );
      const odd = AesByte.double(
        AesByte.double(
          this.#state[offset + SECOND_ROW] ^ this.#state[offset + FOURTH_ROW],
        ),
      );
      this.#state[offset] ^= even;
      this.#state[offset + SECOND_ROW] ^= odd;
      this.#state[offset + THIRD_ROW] ^= even;
      this.#state[offset + FOURTH_ROW] ^= odd;
    }

    this.#mixColumns();
  }
}
