import { expect, test } from "vitest";
import { skipWhitespaceAndComments } from "../index";

test("NUL+TAB+コメント+ホワイトスペースの連鎖をスキップする", () => {
  const tab = 0x09;
  const percent = 0x25;
  const lowercaseC = 0x63;
  const lowercaseO = 0x6f;
  const lowercaseM = 0x6d;
  const lineFeed = 0x0a;
  const space = 0x20;
  const capitalA = 0x41;
  const expectedOffset = 8;

  const data = new Uint8Array([
    0x00, // NUL
    tab, // TAB
    percent,
    lowercaseC,
    lowercaseO,
    lowercaseM,
    lineFeed, // %com\n
    space, // SPACE
    capitalA, // 'A'
  ]);
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});

test("FF+複数コメント+CRLFの連鎖をスキップする", () => {
  const formFeed = 0x0c;
  const percent = 0x25;
  const lowercaseA = 0x61;
  const carriageReturn = 0x0d;
  const lineFeed = 0x0a;
  const lowercaseB = 0x62;
  const capitalB = 0x42;
  const expectedOffset = 8;

  // FF(1) + %a\r\n(4) + %b\n(3) = 8バイトスキップ → 'B'はindex 8
  const data = new Uint8Array([
    formFeed, // FF         [0]
    percent,
    lowercaseA,
    carriageReturn,
    lineFeed, // %a\r\n  [1-4]
    percent,
    lowercaseB,
    lineFeed, // %b\n          [5-7]
    capitalB, // 'B'        [8]
  ]);
  expect(skipWhitespaceAndComments(data, 0)).toBe(expectedOffset);
});
