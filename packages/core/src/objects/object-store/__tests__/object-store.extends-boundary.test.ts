import { assert, expect, test } from "vitest";
import { ObjectStore } from "../index";
import {
  makeChainSource,
  makeCollectionSource,
  type ObjectStreamFixture,
} from "./object-store.extends.test.helpers";
import { makeRef } from "./object-store.test.helpers";

test.each([
  {
    label: "自己循環",
    streams: [
      {
        objectNumber: 10,
        extendsRef: { objectNumber: 10 },
        objects: [{ objectNumber: 5, body: "true" }],
      },
    ],
  },
  {
    label: "二段循環",
    streams: [
      { objectNumber: 10, extendsRef: { objectNumber: 20 } },
      { objectNumber: 20, extendsRef: { objectNumber: 10 } },
    ],
  },
] satisfies readonly {
  readonly label: string;
  readonly streams: readonly ObjectStreamFixture[];
}[])("Extendsの$labelを検出する", async ({ streams }) => {
  const objectNumber = 5;

  const storeResult = ObjectStore.create(makeCollectionSource(streams));
  assert(storeResult.ok);
  const result = await storeResult.value.get(makeRef(objectNumber));
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("/Extends cycle");
  expect(result.error.message).toContain("10-0");
});

test("起点を含む64件のExtendsチェーンは末尾の値を解決する", async () => {
  const chainLength = 64;
  const objectNumber = 5;

  const storeResult = ObjectStore.create(makeChainSource(chainLength), {
    streamCacheCapacity: false,
  });
  assert(storeResult.ok);
  const result = await storeResult.value.get(makeRef(objectNumber));
  assert(result.ok);
  expect(result.value).toEqual({ type: "integer", value: 42 });
});

test("65件のExtendsチェーンは上限超過になる", async () => {
  const chainLength = 65;
  const objectNumber = 5;

  const storeResult = ObjectStore.create(makeChainSource(chainLength));
  assert(storeResult.ok);
  const result = await storeResult.value.get(makeRef(objectNumber));
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("exceeds 64 streams");
});

test("子で値が見つかっても64件目から先の親を解決する前に上限超過になる", async () => {
  const firstStreamObjectNumber = 10;
  const objectNumber = 5;

  const streams = Array.from(
    { length: 64 },
    (_, index): ObjectStreamFixture => {
      const streamObjectNumber = firstStreamObjectNumber + index;
      return {
        objectNumber: streamObjectNumber,
        extendsRef: { objectNumber: streamObjectNumber + 1 },
        objects: index === 0 ? [{ objectNumber, body: "true" }] : [],
      };
    },
  );
  const storeResult = ObjectStore.create(makeCollectionSource(streams));
  assert(storeResult.ok);
  const result = await storeResult.value.get(makeRef(objectNumber));
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("exceeds 64 streams");
});
