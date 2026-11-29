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
      this.#substituteRows(FORWARD_ROW_SHIFT, AesByte.substitute);
      this.#mixColumns();
      this.#addRoundKey(round);
    }

    this.#substituteRows(FORWARD_ROW_SHIFT, AesByte.substitute);
    this.#addRoundKey(this.#schedule.rounds);

    return this.#state;
  }

  /** 戻り値のビューは次のブロックを処理するまで有効。 */
  decrypt(input: Uint8Array, offset = 0): Uint8Array {
    for (let index = 0; index < AES_BLOCK_BYTES; index += 1) {
      this.#state[index] = input[offset + index];
    }

    this.#addRoundKey(this.#schedule.rounds);

    for (let round = this.#schedule.rounds - 1; round > 0; round -= 1) {
      this.#substituteRows(INVERSE_ROW_SHIFT, AesByte.inverseSubstitute);
      this.#addRoundKey(round);
      this.#inverseMixColumns();
    }

    this.#substituteRows(INVERSE_ROW_SHIFT, AesByte.inverseSubstitute);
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

  #substituteRows(
    direction: typeof FORWARD_ROW_SHIFT | typeof INVERSE_ROW_SHIFT,
    substitute: (value: number) => number,
  ): void {
    // 同じ置換を各バイトに適用するため、行の移動と置換は1回の走査にまとめられる。
    for (let column = 0; column < COLUMNS; column += 1) {
      const output = column * ROWS;
      const firstShift = ((column + direction + COLUMNS) % COLUMNS) * ROWS;
      const secondShift = ((column + THIRD_ROW) % COLUMNS) * ROWS;
      const thirdShift = ((column - direction + COLUMNS) % COLUMNS) * ROWS;

      this.#shifted[output] = substitute(this.#state[output]);
      this.#shifted[output + SECOND_ROW] = substitute(
        this.#state[firstShift + SECOND_ROW],
      );
      this.#shifted[output + THIRD_ROW] = substitute(
        this.#state[secondShift + THIRD_ROW],
      );
      this.#shifted[output + FOURTH_ROW] = substitute(
        this.#state[thirdShift + FOURTH_ROW],
      );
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
