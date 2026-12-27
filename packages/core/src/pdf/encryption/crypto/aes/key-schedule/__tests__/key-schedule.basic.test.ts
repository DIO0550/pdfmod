import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../../../__tests__/fixtures/index";
import { none } from "../../../../../../utils/option/index";
import { AesKeySchedule } from "../index";

const roundKeyBytes = 16;

// FIPS 197（2001）付録 A.1・A.3 の鍵と最後のラウンド鍵。
const vectors = [
  {
    algorithm: "AES-128",
    key: "2b7e151628aed2a6abf7158809cf4f3c",
    rounds: 10,
    lastRoundKey: "d014f9a8c9ee2589e13f0cc8b6630ca6",
  },
  {
    algorithm: "AES-256",
    key: "603deb1015ca71be2b73aef0857d77811f352c073b6108d72d9810a30914dff4",
    rounds: 14,
    lastRoundKey: "fe4890d1e6188d0b046df344706c631e",
  },
];

test.each(vectors)("$algorithm は規格どおりのラウンド数で鍵を展開する", ({
  key,
  rounds,
}) => {
  const schedule = AesKeySchedule.create(readHexFixture(key));
  assert(schedule.some);

  expect(schedule.value.rounds).toBe(rounds);
});

test.each(vectors)("$algorithm の最後のラウンド鍵が規格の値と一致する", ({
  key,
  rounds,
  lastRoundKey,
}) => {
  const schedule = AesKeySchedule.create(readHexFixture(key));
  assert(schedule.some);
  const roundKeyOffset = rounds * roundKeyBytes;

  const expanded = Uint8Array.from({ length: roundKeyBytes }, (_, index) =>
    AesKeySchedule.keyByte(schedule.value, roundKeyOffset + index),
  );

  expect(expanded).toEqual(readHexFixture(lastRoundKey));
});

test("PDFのAESで扱わないAES-192の鍵は展開しない", () => {
  const aes192KeyBytes = 24;

  expect(AesKeySchedule.create(new Uint8Array(aes192KeyBytes))).toEqual(none);
});
