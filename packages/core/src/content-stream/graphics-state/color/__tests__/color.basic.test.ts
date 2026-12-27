import { expect, test } from "vitest";
import { Color } from "../../color";
import { ColorSpace } from "../../color-space";

const channels = { gray: 0.5 } as const;
const channels2 = { red: 1, green: 0.5, blue: 0.25 } as const;
const channels3 = { cyan: 0.1, magenta: 0.2, yellow: 0.3, black: 0.4 } as const;
const grayLevel = 0.5;

test.each([
  [0],
  [channels.gray],
  [1],
])("Color.gray(%s) は gray color を返す", (g) => {
  expect(Color.gray(g)).toEqual({ kind: "gray", g });
});

test.each([
  [0, 0, 0],
  [channels2.red, channels2.green, channels2.blue],
])("Color.rgb(%s, %s, %s) は rgb color を返す", (r, g, b) => {
  expect(Color.rgb(r, g, b)).toEqual({ kind: "rgb", r, g, b });
});

test.each([
  [0, 0, 0, 0],
  [channels3.cyan, channels3.magenta, channels3.yellow, channels3.black],
])("Color.cmyk(%s, %s, %s, %s) は cmyk color を返す", (c, m, y, k) => {
  expect(Color.cmyk(c, m, y, k)).toEqual({ kind: "cmyk", c, m, y, k });
});

test("Color.defaultBlack() は kind:gray, g:0 を返す", () => {
  expect(Color.defaultBlack()).toEqual({ kind: "gray", g: 0 });
});

test.each([
  [Color.gray(grayLevel), ColorSpace.deviceGray()],
  [Color.rgb(1, 0, 0), ColorSpace.deviceRGB()],
  [Color.cmyk(0, 1, 1, 0), ColorSpace.deviceCMYK()],
] as const)("Color.colorSpaceOf(%j) は対応する ColorSpace を返す", (color, expected) => {
  expect(Color.colorSpaceOf(color)).toBe(expected);
});

test("Color.rgb は範囲外の値もそのまま保持する (clamp / throw しない仕様の固定)", () => {
  const rgb = { red: -0.1, green: 1.2, blue: 2 } as const;

  expect(Color.rgb(rgb.red, rgb.green, rgb.blue)).toEqual({
    kind: "rgb",
    r: -0.1,
    g: 1.2,
    b: 2,
  });
});
