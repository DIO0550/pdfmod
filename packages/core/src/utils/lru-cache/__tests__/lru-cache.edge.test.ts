import { assert, expect, test } from "vitest";
import { LRUCache } from "../index";

function createCache<K, V>(capacity: number): LRUCache<K, V> {
  const result = LRUCache.create<K, V>(capacity);
  assert(result.ok, "LRUCache.create should succeed");
  return result.value;
}

test("get missはrecency順序を変更しない", () => {
  const cachedValue = 3;
  const expectedGet = 3;

  const cache = createCache<string, number>(2);
  cache.set("a", 1);
  cache.set("b", 2);

  cache.get("missing");

  cache.set("c", cachedValue);
  expect(cache.get("a")).toBeUndefined();
  expect(cache.get("b")).toBe(2);
  expect(cache.get("c")).toBe(expectedGet);
});

test("clearは冪等に動作する", () => {
  const cacheCapacity = 3;

  const cache = createCache<string, number>(cacheCapacity);
  cache.set("a", 1);
  cache.clear();
  expect(cache.size).toBe(0);

  cache.clear();
  expect(cache.size).toBe(0);
});
