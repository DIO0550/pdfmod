import { expect, test } from "vitest";
import { PathSegment } from "../../path-segment";

const point = { x: 100.5, y: -42 } as const;
const controlPoints = { x1: 1, y1: 2, x2: 3, y2: 4, x3: 5, y3: 6 } as const;
const controlPoints2 = {
  x1: -10.5,
  y1: 0,
  x2: 0.25,
  y2: -7,
  x3: 100,
  y3: 200,
} as const;
const rectangle = { x: 0, y: 0, width: 100, height: 50 } as const;
const rectangle2 = { x: 10, y: 20, width: -5, height: -7 } as const;
const line = { x: 3, y: 4 } as const;
const curve = {
  controlX1: 1,
  controlY1: 2,
  controlX2: 3,
  controlY2: 4,
  endX: 5,
  endY: 6,
} as const;
const rect = { x: 0, y: 0, width: 10, height: 20 } as const;

test.each([
  [0, 0],
  [point.x, point.y],
])("PathSegment.moveTo(%s, %s) は moveTo segment を返す", (x, y) => {
  expect(PathSegment.moveTo(x, y)).toEqual({ kind: "moveTo", x, y });
});

test.each([
  [0, 0],
  [point.x, point.y],
])("PathSegment.lineTo(%s, %s) は lineTo segment を返す", (x, y) => {
  expect(PathSegment.lineTo(x, y)).toEqual({ kind: "lineTo", x, y });
});

test.each([
  [
    controlPoints.x1,
    controlPoints.y1,
    controlPoints.x2,
    controlPoints.y2,
    controlPoints.x3,
    controlPoints.y3,
  ],
  [
    controlPoints2.x1,
    controlPoints2.y1,
    controlPoints2.x2,
    controlPoints2.y2,
    controlPoints2.x3,
    controlPoints2.y3,
  ],
])("PathSegment.curveTo(%s, %s, %s, %s, %s, %s) は 6 operand を保持する curveTo segment を返す", (x1, y1, x2, y2, x3, y3) => {
  expect(PathSegment.curveTo(x1, y1, x2, y2, x3, y3)).toEqual({
    kind: "curveTo",
    x1,
    y1,
    x2,
    y2,
    x3,
    y3,
  });
});

test("PathSegment.close は kind:close のみを持つ segment を返す", () => {
  expect(PathSegment.close()).toEqual({ kind: "close" });
});

test.each([
  [rectangle.x, rectangle.y, rectangle.width, rectangle.height],
  [rectangle2.x, rectangle2.y, rectangle2.width, rectangle2.height],
])("PathSegment.rect(%s, %s, %s, %s) は rect segment を返す", (x, y, width, height) => {
  expect(PathSegment.rect(x, y, width, height)).toEqual({
    kind: "rect",
    x,
    y,
    width,
    height,
  });
});

const moveToSample = PathSegment.moveTo(1, 2);
const lineToSample = PathSegment.lineTo(line.x, line.y);
const curveToSample = PathSegment.curveTo(
  curve.controlX1,
  curve.controlY1,
  curve.controlX2,
  curve.controlY2,
  curve.endX,
  curve.endY,
);
const closeSample = PathSegment.close();
const rectSample = PathSegment.rect(rect.x, rect.y, rect.width, rect.height);

test.each([
  [moveToSample, true],
  [lineToSample, false],
  [curveToSample, false],
  [closeSample, false],
  [rectSample, false],
] as const)("PathSegment.isMoveTo(%j) は %s を返す", (segment, expected) => {
  expect(PathSegment.isMoveTo(segment)).toBe(expected);
});

test.each([
  [moveToSample, false],
  [lineToSample, true],
  [curveToSample, false],
  [closeSample, false],
  [rectSample, false],
] as const)("PathSegment.isLineTo(%j) は %s を返す", (segment, expected) => {
  expect(PathSegment.isLineTo(segment)).toBe(expected);
});

test.each([
  [moveToSample, false],
  [lineToSample, false],
  [curveToSample, true],
  [closeSample, false],
  [rectSample, false],
] as const)("PathSegment.isCurveTo(%j) は %s を返す", (segment, expected) => {
  expect(PathSegment.isCurveTo(segment)).toBe(expected);
});

test.each([
  [moveToSample, false],
  [lineToSample, false],
  [curveToSample, false],
  [closeSample, true],
  [rectSample, false],
] as const)("PathSegment.isClose(%j) は %s を返す", (segment, expected) => {
  expect(PathSegment.isClose(segment)).toBe(expected);
});

test.each([
  [moveToSample, false],
  [lineToSample, false],
  [curveToSample, false],
  [closeSample, false],
  [rectSample, true],
] as const)("PathSegment.isRect(%j) は %s を返す", (segment, expected) => {
  expect(PathSegment.isRect(segment)).toBe(expected);
});
