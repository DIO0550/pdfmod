import { assert, expect, test } from "vitest";
import { readHexFixture } from "../../../../__tests__/fixtures/index";
import { ByteOffset } from "../../../../pdf/types/byte-offset/index";
import { GenerationNumber } from "../../../../pdf/types/generation-number/index";
import { ObjectNumber } from "../../../../pdf/types/object-number/index";
import { parseTrailer } from "../index";

const encoder = new TextEncoder();

function encode(s: string): Uint8Array {
  return encoder.encode(s);
}

function trailerAt(
  content: string,
  offset = 0,
): { data: Uint8Array; offset: ByteOffset } {
  return { data: encode(content), offset: ByteOffset.of(offset) };
}

test("parseTrailerが関数としてexportされている", () => {
  expect(typeof parseTrailer).toBe("function");
});

test("必須キーのみの最小トレーラ辞書をパースする", () => {
  const { data, offset } = trailerAt("trailer << /Root 1 0 R /Size 10 >>");
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value).toEqual({
    root: {
      objectNumber: ObjectNumber.of(1),
      generationNumber: GenerationNumber.of(0),
    },
    size: 10,
  });
});

test("/Prevを含む辞書からprevが数値として抽出される", () => {
  const expectedPrev = 1234;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Prev 1234 >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.prev).toBe(expectedPrev);
});

test("/Prevがない辞書でprevがundefinedである", () => {
  const { data, offset } = trailerAt("trailer << /Root 1 0 R /Size 10 >>");
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.prev).toBeUndefined();
});

test("/XRefStmを含む辞書からxrefStmが数値として抽出される（ハイブリッド参照ファイル, ISO 32000-1 §7.5.8.4）", () => {
  const expectedXrefStm = 5000;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /XRefStm 5000 >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.xrefStm).toBe(expectedXrefStm);
});

test("/XRefStmがない辞書でxrefStmがundefinedである", () => {
  const { data, offset } = trailerAt("trailer << /Root 1 0 R /Size 10 >>");
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.xrefStm).toBeUndefined();
});

test("/Infoを含む辞書からinfoが間接参照として抽出される", () => {
  const objectNumber = 5;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Info 5 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.info).toEqual({
    objectNumber: ObjectNumber.of(objectNumber),
    generationNumber: GenerationNumber.of(0),
  });
});

test("/IDのhex stringペアが[Uint8Array, Uint8Array]に変換される", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /ID [<abc123> <def456>] >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  assert(result.value.id);
  expect(result.value.id[0]).toEqual(readHexFixture("abc123"));
  expect(result.value.id[1]).toEqual(readHexFixture("def456"));
});

test("/IDのLiteralStringが正しくUint8Arrayに変換される", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /ID [(abc) (def)] >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  assert(result.value.id);
  expect(result.value.id[0]).toEqual(new TextEncoder().encode("abc"));
  expect(result.value.id[1]).toEqual(new TextEncoder().encode("def"));
});

test("/IDの8進エスケープの上位オーバーフローを無視する", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /ID [(\\400) (\\777)] >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  assert(result.value.id);
  expect(result.value.id[0]).toEqual(new Uint8Array([0x00]));
  expect(result.value.id[1]).toEqual(readHexFixture("ff"));
});

test.each([
  { label: "LF", ws: "\n" },
  { label: "CR", ws: "\r" },
  { label: "CRLF", ws: "\r\n" },
  { label: "複数スペース", ws: "   " },
])("trailerと<<の間に$labelがある場合に正しくパースされる", ({ ws }) => {
  const expectedSize = 10;

  const content = `trailer${ws}<< /Root 1 0 R /Size 10 >>`;
  const { data, offset } = trailerAt(content);
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.size).toBe(expectedSize);
});

test("未サポートキー(単一トークン値)を含む辞書が正常にパースされる", () => {
  const expectedSize = 10;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Unsupported 3 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.size).toBe(expectedSize);
});

test("/Encryptを含む辞書からencryptが間接参照として抽出される", () => {
  const objectNumber = 3;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Encrypt 3 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.encrypt).toEqual({
    objectNumber: ObjectNumber.of(objectNumber),
    generationNumber: GenerationNumber.of(0),
  });
});

test("/Encryptが直接辞書として与えられた場合にPdfDictionaryとして抽出される", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Encrypt << /Filter /Standard /V 1 /R 2 /P -44 >> >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  assert(result.value.encrypt !== undefined);
  assert(!("objectNumber" in result.value.encrypt));
  expect(result.value.encrypt.type).toBe("dictionary");
  expect(result.value.encrypt.entries.get("V")).toEqual({
    type: "integer",
    value: 1,
  });
});

test.each([
  { key: "Encrypt", field: "encrypt" as const },
  { key: "Info", field: "info" as const },
  { key: "Prev", field: "prev" as const },
  { key: "ID", field: "id" as const },
  { key: "XRefStm", field: "xrefStm" as const },
])("/$keyがnullの場合はキー不在と同義に扱われ$fieldがundefinedになる（ISO 32000-1 §7.3.9）", ({
  key,
  field,
}) => {
  const { data, offset } = trailerAt(
    `trailer << /Root 1 0 R /Size 10 /${key} null >>`,
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value[field]).toBeUndefined();
});

test("/Encryptがない辞書でencryptがundefinedである", () => {
  const { data, offset } = trailerAt("trailer << /Root 1 0 R /Size 10 >>");
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.encrypt).toBeUndefined();
});

test("未知キーの値がネストされた辞書の場合に正しく読み飛ばされる", () => {
  const expectedSize = 10;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Unknown << /A 1 /B << /C 2 >> >> >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.size).toBe(expectedSize);
});

test("未知キーの値がネストされた配列の場合に正しく読み飛ばされる", () => {
  const expectedSize = 10;

  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Unknown [1 [2 3] 4] >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.size).toBe(expectedSize);
});

test("未知キーの値が間接参照の場合に3トークンとも正しく読み飛ばされる", () => {
  const expectedSize = 10;

  const { data, offset } = trailerAt(
    "trailer << /Unknown 1 0 R /Root 1 0 R /Size 10 >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.size).toBe(expectedSize);
});

test("全キーを含むトレーラ辞書が正しくパースされる", () => {
  const tokenOffset = 9876;
  const objectNumber = 5;

  const { data, offset } = trailerAt(
    "trailer << /Size 42 /Root 1 0 R /Prev 9876 /Info 5 0 R /ID [<aabb> <ccdd>] >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value).toEqual({
    root: {
      objectNumber: ObjectNumber.of(1),
      generationNumber: GenerationNumber.of(0),
    },
    size: 42,
    prev: ByteOffset.of(tokenOffset),
    info: {
      objectNumber: ObjectNumber.of(objectNumber),
      generationNumber: GenerationNumber.of(0),
    },
    id: [readHexFixture("aabb"), readHexFixture("ccdd")],
  });
});

test("trailerがファイル中間にある場合にオフセット指定でパースできる", () => {
  const prefix = "xref\n0 1\n0000000000 65535 f\r\n";
  const trailerStr = "trailer << /Root 1 0 R /Size 1 >>";
  const content = prefix + trailerStr;
  const data = encode(content);
  const result = parseTrailer(data, ByteOffset.of(prefix.length));
  assert(result.ok);
  expect(result.value.size).toBe(1);
});

// trailer は DirectObject.parse に foldFreeListRef: false を渡し、0 G R を null に畳ませない。
// 畳むと /Prev・/XRefStm（間接参照ではなく xref セクションへのバイトオフセット）まで
// 巻き込み、mergeXRefChain のチェーン走査が途中で正常終了して古い revision の
// オブジェクトが黙って消える（silent data loss）。0 の正規化は dict-builder の
// 参照型 3 キーだけに限定する（#334 / D-5b、#304 で委譲後も維持）。
test("/Prev に 0 G R を与えても null に畳まれずエラーになる", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Prev 0 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(!result.ok);
  expect(result.error.code).toBe("XREF_TABLE_INVALID");
});

test("/Info の 0 G R は DirectObject.parse を素通りし dict-builder 側で未設定に正規化される", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Info 0 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.info).toBeUndefined();
});

test("/Encrypt の 0 G R は dict-builder 側で未設定に正規化される", () => {
  const { data, offset } = trailerAt(
    "trailer << /Root 1 0 R /Size 10 /Encrypt 0 0 R >>",
  );
  const result = parseTrailer(data, offset);
  assert(result.ok);
  expect(result.value.encrypt).toBeUndefined();
});
