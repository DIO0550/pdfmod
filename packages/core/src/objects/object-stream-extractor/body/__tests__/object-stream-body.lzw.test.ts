import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { ObjectNumber } from "../../../../pdf/types/object-number/index";
import { ObjectParser } from "../../../object-parser/index";
import { ObjectStreamBody } from "../index";

test("LZW 圧縮の ObjStm から指定番号のオブジェクトを抽出する", async () => {
  const objectNumber = 15;
  const objectNumber2 = 10;

  const compressed = readHexFixture("800c4602018080e8723a996020");
  const header = new TextEncoder().encode(
    `15 0 obj\n<< /Type /ObjStm /Filter /LZWDecode /N 1 /First 5 /Length ${compressed.length} >>\nstream\n`,
  );
  const footer = new TextEncoder().encode("\nendstream\nendobj\n");
  const data = new Uint8Array(
    header.length + compressed.length + footer.length,
  );
  data.set(header);
  data.set(compressed, header.length);
  data.set(footer, header.length + compressed.length);
  const parsed = await ObjectParser.parseIndirectObject(data, ByteOffset.of(0));
  assert(parsed.ok);
  assert(parsed.value.body.type === "stream");

  const result = await ObjectStreamBody.extract({
    stream: parsed.value.body,
    streamObjNum: ObjectNumber.of(objectNumber),
    targetObjNum: ObjectNumber.of(objectNumber2),
    indexInStream: 0,
  });

  expect(result).toEqual({ ok: true, value: { type: "boolean", value: true } });
});
