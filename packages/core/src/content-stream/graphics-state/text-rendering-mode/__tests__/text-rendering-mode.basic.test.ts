import { expect, test } from "vitest";
import { TextRenderingMode } from "../../text-rendering-mode";

const invisible = 3;
const fillClip = 4;
const strokeClip = 5;
const fillStrokeClip = 6;
const clip = 7;
const invalidMode = 8;
const invalidMode2 = 1.5;

test.each([
  0,
  1,
  2,
  invisible,
  fillClip,
  strokeClip,
  fillStrokeClip,
  clip,
] as const)("create(%d)はnを保持する", (n) => {
  expect(TextRenderingMode.create(n)).toBe(n);
});

test("TextRenderingMode.allowed は [0,1,2,3,4,5,6,7] を保持する", () => {
  expect(TextRenderingMode.allowed).toEqual([
    0,
    1,
    2,
    invisible,
    fillClip,
    strokeClip,
    fillStrokeClip,
    clip,
  ]);
});

test.each([
  0,
  1,
  2,
  invisible,
  fillClip,
  strokeClip,
  fillStrokeClip,
  clip,
] as const)("TextRenderingMode.isValid(%d) は true を返す", (n) => {
  expect(TextRenderingMode.isValid(n)).toBe(true);
});

test.each([
  invalidMode,
  -1,
  invalidMode2,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  Number.MAX_SAFE_INTEGER,
])("TextRenderingMode.isValid(%s) は false を返す", (n) => {
  expect(TextRenderingMode.isValid(n)).toBe(false);
});
