import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { Predictor } from "../index";

const defaultParams = {
  predictor: 1,
  colors: 1,
  bitsPerComponent: 8,
  columns: 4,
};

test("Predictor=1（予測子なし）はデータをそのまま返す", () => {
  const data = readHexFixture("01020304");
  const result = Predictor.apply(data, defaultParams);

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("01020304"));
});

test("Predictor=12（PNG Up）は各バイトに直上行の同位置バイトを加算して復元する", () => {
  // tag=2(Up) の2行: row0=[10,20,30,40](上行なしなので加算0), row1=[1,1,1,1](上行を加算)
  const data = readHexFixture("020a141e280201010101");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 12 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("0a141e280b151f29"));
});

test("Predictor=10（PNG None）はタグバイトを除去するだけで値は変えない", () => {
  const data = readHexFixture("0005060708");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 10 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("05060708"));
});

test("Predictor=11（PNG Sub）は同行内の左バイトを加算して復元する", () => {
  const data = readHexFixture("0105030303");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 11 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("05080b0e"));
});

test("Predictor=13（PNG Average）は左と直上の平均（切り捨て）を加算して復元する", () => {
  const data = readHexFixture("030a0a0a0a");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 13 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("0a0f1112"));
});

test("Predictor=14（PNG Paeth）はPaeth予測子で選んだ近傍値を加算して復元する", () => {
  const data = readHexFixture("0407070707");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 14 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("070e151c"));
});

test("Predictor=12で複数行を跨いで直上値が正しく引き継がれる（3行）", () => {
  const data = new Uint8Array([2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1]);
  const result = Predictor.apply(data, { ...defaultParams, predictor: 12 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("010101010202020203030303"));
});

test("Predictor=12は255を超える加算を256でラップする", () => {
  const data = readHexFixture("02c80264");
  const result = Predictor.apply(data, {
    predictor: 12,
    colors: 1,
    bitsPerComponent: 8,
    columns: 1,
  });

  assert(result.ok);
  // row0 = 200, row1 = (100 + 200) % 256 = 44
  expect(result.value).toEqual(readHexFixture("c82c"));
});

test("Predictor=2（TIFF）はColors=1のとき左バイトを加算して復元する", () => {
  const data = readHexFixture("0a050505");
  const result = Predictor.apply(data, { ...defaultParams, predictor: 2 });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("0a0f1419"));
});

test("Predictor=2（TIFF）はColors=2のとき同一チャンネルの左ピクセルを加算して復元する", () => {
  const data = readHexFixture("0a140505");
  const result = Predictor.apply(data, {
    predictor: 2,
    colors: 2,
    bitsPerComponent: 8,
    columns: 2,
  });

  assert(result.ok);
  expect(result.value).toEqual(readHexFixture("0a140f19"));
});
