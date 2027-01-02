import { assert, expect, test } from "vitest";
import { readHexFixture as hex } from "../../../../__tests__/fixtures/index";
import { buildPdfWithEncryptDict } from "../../../../document/pdf-document/__tests__/pdf-document.test.helpers";
import { ObjectStore } from "../../../../objects/object-store/index";
import { scanStartXRef } from "../../../../xref/startxref/index";
import { parseXRefTable } from "../../../../xref/table/index";
import { parseTrailer } from "../../../../xref/trailer/index";
import { EncryptDictionary } from "../../index";
import { Aes256FileKey, PasswordRoles } from "../index";

test("R6 PDF の /Encrypt を解決し、空の利用者と所有者が同じ鍵を得る", async () => {
  // Rust の r6-empty-user.pdf にある 6 0 obj の本体。
  const data =
    buildPdfWithEncryptDict(`<< /CF << /StdCF << /AuthEvent /DocOpen /CFM /AESV3 /Length 32 >> >>
  /Filter /Standard /Length 256
  /O <0c01ed41d0aef029439ce19f7986386d2f5ed3c79304666ca728cdffc99a0fe7d41a7f771c09e7089a433e962383b1ab>
  /OE <159abf48d6f9c27d34f32f8a9d1d57bae7f87def7dbfb72507f0df40508ad600>
  /P -4 /Perms <69dba27236cca1287cf8fc3c155f6b58> /R 6 /StmF /StdCF /StrF /StdCF
  /U <9c5dcd0995ef2b1ad7dae7144b6739ab9a6d8e445d13dae58a17b2cbf5e0ce7a6eddfcaa734bd957e33b9b10decee021>
  /UE <cb5e761235424db4edc8969c2b38c0a3e4159502e5a5e3cb09269b026eb6cad3> /V 5 >>`);
  const start = scanStartXRef(data);
  assert(start.ok);

  const table = parseXRefTable(data, start.value);
  assert(table.ok);

  const { xref, trailerOffset } = table.value;
  const trailer = parseTrailer(data, trailerOffset);
  assert(trailer.ok);
  const ref = trailer.value.encrypt;
  assert(ref && "objectNumber" in ref);

  const store = ObjectStore.create({ xref, data });
  assert(store.ok);
  const dictionary = await store.value.get(ref);
  assert(dictionary.ok && dictionary.value.type === "dictionary");
  const target = xref.entries.get(ref.objectNumber);
  assert(target?.type === 1);

  const parsed = EncryptDictionary.fromDictionary(
    dictionary.value,
    target.offset,
  );
  assert(parsed.ok && parsed.value.type === "Standard");
  const { handler } = parsed.value;

  const user = Aes256FileKey.derive(handler, PasswordRoles.User, "");
  const owner = Aes256FileKey.derive(handler, PasswordRoles.Owner, "owner-r6");

  const expected = hex(
    "1524ac4e012f0cdeeae8ae285f65f9202b06410edcb3ea39b80f77a0d3c49220",
  );
  expect(user).toEqual({ ok: true, value: expected });
  expect(owner).toEqual(user);
  expect(Aes256FileKey.derive(handler, PasswordRoles.Owner, "")).toEqual({
    ok: false,
    error: { code: "INCORRECT_PASSWORD" },
  });
});
