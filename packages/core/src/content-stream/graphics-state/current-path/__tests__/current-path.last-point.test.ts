import { assert, expect, test } from "vitest";
import {
  CurrentPath,
  type CurrentPath as CurrentPathType,
} from "../../current-path";
import { PathSegment } from "../../path-segment";

const appendSegments = (
  segments: ReadonlyArray<PathSegment>,
): CurrentPathType => {
  let path = CurrentPath.empty();
  for (const segment of segments) {
    path = CurrentPath.append(path, segment);
  }
  return path;
};

test("空 path の lastPoint は none を返す", () => {
  expect(CurrentPath.lastPoint(CurrentPath.empty())).toEqual({ some: false });
});

test("末尾 moveTo の座標を current point として返す", () => {
  const start = { x: 100, y: 200 } as const;

  const path = appendSegments([PathSegment.moveTo(start.x, start.y)]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 100, y: 200 });
});

test("末尾 lineTo の終点を current point として返す", () => {
  const start = { x: 100, y: 200 } as const;
  const line = { x: 300, y: 400 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 300, y: 400 });
});

test("末尾 curveTo の終点を current point として返す", () => {
  const start = { x: 100, y: 200 } as const;
  const curve = {
    controlX1: 300,
    controlY1: 400,
    controlX2: 500,
    controlY2: 600,
    endX: 700,
    endY: 800,
  } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.curveTo(
      curve.controlX1,
      curve.controlY1,
      curve.controlX2,
      curve.controlY2,
      curve.endX,
      curve.endY,
    ),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 700, y: 800 });
});

test("末尾 rect の左下座標を current point として返す", () => {
  const rect = { x: 10, y: 20, width: 100, height: 50 } as const;

  const path = appendSegments([
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 10, y: 20 });
});

test("末尾 close は直近の moveTo の座標を current point として返す", () => {
  const start = { x: 100, y: 100 } as const;
  const line = { x: 200, y: 200 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 100, y: 100 });
});

test("末尾 close は rect の座標を subpath 開始点として返す", () => {
  const rect = { x: 10, y: 10, width: 100, height: 50 } as const;

  const path = appendSegments([
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
    PathSegment.close(),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 10, y: 10 });
});

test("複数 subpath の末尾 close は最後の subpath 開始点を返す", () => {
  const start = { x: 10, y: 10 } as const;
  const line = { x: 20, y: 20 } as const;
  const start2 = { x: 50, y: 50 } as const;
  const line2 = { x: 60, y: 60 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
    PathSegment.moveTo(start2.x, start2.y),
    PathSegment.lineTo(line2.x, line2.y),
    PathSegment.close(),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 50, y: 50 });
});

test("連続する close は同じ subpath 開始点を返す", () => {
  const start = { x: 100, y: 100 } as const;
  const line = { x: 200, y: 200 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
    PathSegment.close(),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 100, y: 100 });
});

test("close の後方走査は直近の rect を subpath 起点として扱う", () => {
  const start = { x: 10, y: 10 } as const;
  const line = { x: 20, y: 20 } as const;
  const rect = { x: 30, y: 30, width: 40, height: 40 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
    PathSegment.rect(rect.x, rect.y, rect.width, rect.height),
    PathSegment.close(),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value).toEqual({ x: 30, y: 30 });
});

test("開始 segment のない close は none を返す", () => {
  const path = appendSegments([PathSegment.close()]);

  expect(CurrentPath.lastPoint(path)).toEqual({ some: false });
});

test("座標の NaN と Infinity は検証せずそのまま返す", () => {
  const path = appendSegments([
    PathSegment.moveTo(Number.NaN, Number.POSITIVE_INFINITY),
  ]);

  const result = CurrentPath.lastPoint(path);

  assert(result.some);
  expect(result.value.x).toBeNaN();
  expect(result.value.y).toBe(Number.POSITIVE_INFINITY);
});

test("lastPoint 呼び出し後も segments の参照と内容は不変", () => {
  const start = { x: 10, y: 20 } as const;
  const line = { x: 30, y: 40 } as const;

  const path = appendSegments([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
  ]);
  const beforeSegments = path.segments;

  CurrentPath.lastPoint(path);

  expect(path.segments).toBe(beforeSegments);
  expect(path.segments).toEqual([
    PathSegment.moveTo(start.x, start.y),
    PathSegment.lineTo(line.x, line.y),
    PathSegment.close(),
  ]);
});
