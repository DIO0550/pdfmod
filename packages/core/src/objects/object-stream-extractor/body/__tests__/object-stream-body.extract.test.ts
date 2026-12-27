import { assert, expect, test, vi } from "vitest";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { ObjectNumber } from "../../../../pdf/types/object-number/index";
import { LRUCache } from "../../../../utils/lru-cache/index";
import { err, ok } from "../../../../utils/result/index";
import { ObjectParser } from "../../../object-parser/index";
import * as flateDecompressorModule from "../../flate-decompressor/index";
import { ObjectStreamBody } from "../index";
import {
  enc,
  makeObjStmDict,
  makeStreamObj,
} from "./object-stream-body.test.helpers";

test("オブジェクトストリームから指定インデックスのオブジェクトを抽出できる", async () => {
  const data = enc("10 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockReturnValue(ok({ type: "boolean", value: true }));

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(result.ok);
    expect(result.value).toEqual({ type: "boolean", value: true });
  } finally {
    parseSpy.mockRestore();
  }
});

test("/Filter不在の未圧縮ObjStmからオブジェクトを抽出できる", async () => {
  const rawData = enc("10 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(rawData, dict);
  const flateSpy = vi.spyOn(flateDecompressorModule, "createFlateDecompressor");
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockReturnValue(ok({ type: "boolean", value: true }));

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(result.ok);
    expect(flateSpy).not.toHaveBeenCalled();
  } finally {
    flateSpy.mockRestore();
    parseSpy.mockRestore();
  }
});

test("同一ストリームの2回目のアクセスでキャッシュから展開済みデータを取得し展開をスキップする", async () => {
  const decompressed = enc("10 0 11 5 true << /K /V >>");
  let decompressCount = 0;

  const dict = makeObjStmDict({
    N: { type: "integer", value: 2 },
    First: { type: "integer", value: 10 },
  });

  const stream = makeStreamObj(enc("compressed"), dict);
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockReturnValue(ok({ type: "boolean", value: true }));
  const flateSpy = vi
    .spyOn(flateDecompressorModule, "createFlateDecompressor")
    .mockReturnValue({
      decompress: () => {
        decompressCount++;
        return Promise.resolve(ok(decompressed));
      },
    });

  try {
    const cacheCapacity = 8;
    const objectNumber = 10;
    const objectNumber2 = 15;
    const objectNumber3 = 11;

    const cacheResult = LRUCache.create<ObjectNumber, Uint8Array>(
      cacheCapacity,
    );
    assert(cacheResult.ok);
    const cache = cacheResult.value;

    const r1 = await ObjectStreamBody.extract({
      stream,
      cache,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(r1.ok);
    expect(decompressCount).toBe(1);

    const r2 = await ObjectStreamBody.extract({
      stream,
      cache,
      targetObjNum: ObjectNumber.of(objectNumber3),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 1,
    });
    assert(r2.ok);
    expect(decompressCount).toBe(1);
  } finally {
    flateSpy.mockRestore();
    parseSpy.mockRestore();
  }
});

test("FlateDecode展開がエラーを返した場合にエラーを伝播する", async () => {
  const dict = makeObjStmDict();
  const stream = makeStreamObj(enc("compressed"), dict);
  const flateSpy = vi
    .spyOn(flateDecompressorModule, "createFlateDecompressor")
    .mockReturnValue({
      decompress: () =>
        Promise.resolve(
          err({
            code: "FLATEDECODE_FAILED",
            message: "decompress failed",
          }),
        ),
    });

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(!result.ok);
    expect(result.error.code).toBe("FLATEDECODE_FAILED");
  } finally {
    flateSpy.mockRestore();
  }
});

test("インデックスが/N以上の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const data = enc("10 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 5,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INDEX_OUT_OF_RANGE");
});

test("インデックスが負値の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const stream = makeStreamObj(new Uint8Array(0));

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: -1,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
});

test("インデックスが非整数の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const stream = makeStreamObj(new Uint8Array(0));

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0.5,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
});

test("/Firstが展開済みデータ長を超える場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const dict = makeObjStmDict({ First: { type: "integer", value: 999 } });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(enc("short"), dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("/First");
});

test("ヘッダのトークンが不足している場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const data = enc("10 extra_object_data");
  const dict = makeObjStmDict({
    N: { type: "integer", value: 1 },
    First: { type: "integer", value: 3 },
  });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_HEADER_INVALID");
});

test("対象オブジェクトのoffsetが展開済みデータの本文範囲外の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const data = enc("10 999 x");
  const dict = makeObjStmDict({
    First: { type: "integer", value: 6 },
    N: { type: "integer", value: 1 },
  });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("offset");
});

test("ObjectParser.parseがエラーを返した場合にエラーを伝播する", async () => {
  const data = enc("10 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockReturnValue(
      err({ code: "OBJECT_STREAM_INVALID", message: "parse failed" }),
    );

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(!result.ok);
    expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  } finally {
    parseSpy.mockRestore();
  }
});

test("抽出結果がstream型の場合にエラーを返す", async () => {
  const data = enc("10 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);
  const parseSpy = vi.spyOn(ObjectParser, "parse").mockReturnValue(
    ok({
      type: "stream",
      dictionary: { type: "dictionary", entries: new Map() },
      data: new Uint8Array(),
    }),
  );

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(!result.ok);
    expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
    expect(result.error.message).toContain("stream");
  } finally {
    parseSpy.mockRestore();
  }
});

test("ヘッダのobjNumがtargetObjNumと不一致の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const data = enc("99 0 true");
  const dict = makeObjStmDict();
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("does not match");
});

test("同一ストリームの異なるインデックスのオブジェクトを抽出できる", async () => {
  const data = enc("10 0 11 5 true << /K /V >>");
  const dict = makeObjStmDict({
    N: { type: "integer", value: 2 },
    First: { type: "integer", value: 10 },
  });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  let parseCallData: Uint8Array = new Uint8Array(0);
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockImplementation((callData: Uint8Array, offset: ByteOffset) => {
      parseCallData = callData;
      expect(offset).toBe(ByteOffset.of(0));
      return ok({ type: "boolean", value: true });
    });

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;
    const objectNumber3 = 11;

    const r1 = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(r1.ok);
    expect(new TextDecoder().decode(parseCallData)).toBe("true ");

    const r2 = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber3),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 1,
    });
    assert(r2.ok);
    expect(new TextDecoder().decode(parseCallData)).toBe("<< /K /V >>");
  } finally {
    parseSpy.mockRestore();
  }
});

test("extractはオブジェクトデータ範囲が空の場合にエラーを返す", async () => {
  const objectNumber = 10;
  const objectNumber2 = 15;

  const data = enc("10 0 11 0 true << /K /V >>");
  const dict = makeObjStmDict({
    N: { type: "integer", value: 2 },
    First: { type: "integer", value: 10 },
  });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);

  const result = await ObjectStreamBody.extract({
    stream,
    targetObjNum: ObjectNumber.of(objectNumber),
    streamObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });
  assert(!result.ok);
  expect(result.error.code).toBe("OBJECT_STREAM_INVALID");
  expect(result.error.message).toContain("empty");
});

test("cache=undefinedでキャッシュ無効化して正常に抽出できる", async () => {
  const data = enc("10 0 true");
  const dict = makeObjStmDict({
    N: { type: "integer", value: 1 },
    First: { type: "integer", value: 4 },
  });
  dict.entries.delete("Filter");
  const stream = makeStreamObj(data, dict);
  const parseSpy = vi
    .spyOn(ObjectParser, "parse")
    .mockReturnValue(ok({ type: "boolean", value: true }));

  try {
    const objectNumber = 10;
    const objectNumber2 = 15;

    const result = await ObjectStreamBody.extract({
      stream,
      targetObjNum: ObjectNumber.of(objectNumber),
      streamObjNum: ObjectNumber.of(objectNumber2),
      indexInStream: 0,
    });
    assert(result.ok);
    expect(result.value).toStrictEqual({ type: "boolean", value: true });
  } finally {
    parseSpy.mockRestore();
  }
});
