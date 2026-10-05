import test from "node:test";
import assert from "node:assert/strict";
import { appendProductRow, setProductTranslation, updateProductRow } from "../src/lib/product-editor.js";

test("structured product edits preserve unknown WooCommerce object fields", () => {
  const original = [{ id: 17, name: "Beans", slug: "beans", extension_data: { keep: true } }];
  const changed = updateProductRow(original, 0, "name", "Coffee");
  assert.deepEqual(changed[0], { ...original[0], name: "Coffee" });
  assert.deepEqual(original[0], { id: 17, name: "Beans", slug: "beans", extension_data: { keep: true } });
  assert.deepEqual(updateProductRow(changed, 0, "id", "42", "number")[0], { ...changed[0], id: 42 });
});

test("repeatable taxonomy and translation edits retain untouched fields and locales", () => {
  const row = appendProductRow([{ id: 4, name: "Single origin" }], [{ key: "id", kind: "number" }, { key: "name" }]);
  assert.deepEqual(row[1], { id: "", name: "" });
  const copy = setProductTranslation({ vi: { name: "Mới", notes: "Giữ" }, en: { name: "New" } }, "vi", "name", "Cà phê mới");
  assert.deepEqual(copy.vi, { name: "Cà phê mới", notes: "Giữ" });
  assert.equal(copy.en.name, "New");
});
