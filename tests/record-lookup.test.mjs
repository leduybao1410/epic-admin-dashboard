import test from "node:test";
import assert from "node:assert/strict";
import { buildLookupHref, detectRecordCode, mapLookupItems } from "../src/lib/record-lookup.js";

test("detects order codes with and without the EPIC- prefix", () => {
  assert.deepEqual(detectRecordCode("EPIC-7K3M9X"), { kind: "order", value: "EPIC-7K3M9X" });
  assert.deepEqual(detectRecordCode("epic-7k3m9x"), { kind: "order", value: "EPIC-7K3M9X" });
  assert.deepEqual(detectRecordCode("  7K3M9X "), { kind: "order", value: "EPIC-7K3M9X" });
});

test("detects shipment tracking codes with a digit and no spaces", () => {
  assert.deepEqual(detectRecordCode("VTP123456789"), { kind: "shipment", value: "VTP123456789" });
  assert.deepEqual(detectRecordCode("vtp-123-456"), { kind: "shipment", value: "VTP-123-456" });
  assert.deepEqual(detectRecordCode("VTP123"), { kind: "shipment", value: "VTP123" });
  assert.deepEqual(detectRecordCode("3412345678"), { kind: "shipment", value: "3412345678" });
});

test("does not treat page-name queries or ambiguous words as codes", () => {
  assert.deepEqual(detectRecordCode("don hang"), { kind: null, value: "don hang" });
  assert.deepEqual(detectRecordCode("orders"), { kind: null, value: "orders" });
  assert.deepEqual(detectRecordCode("EPIC-000000"), { kind: null, value: "EPIC-000000" });
  assert.deepEqual(detectRecordCode("1234"), { kind: null, value: "1234" });
  assert.deepEqual(detectRecordCode(""), { kind: null, value: "" });
});

test("builds module-scoped deep links with search and record params", () => {
  assert.equal(buildLookupHref({ kind: "order", value: "EPIC-7K3M9X", id: 1042 }), "/orders?search=EPIC-7K3M9X&record=1042");
  assert.equal(buildLookupHref({ kind: "shipment", value: "VTP123456789", id: 77 }), "/shipments?search=VTP123456789&record=77");
  assert.equal(buildLookupHref({ kind: null, value: "", id: 0 }), "");
});

test("maps order and shipment rows into launcher results and skips invalid ids", () => {
  assert.deepEqual(mapLookupItems("order", "EPIC-7K3M9X", [
    { id: 1042, number: "EPIC-7K3M9X", customer: "Mai" },
    { id: 0, number: "EPIC-ZZZZZZ" },
  ]), [{ kind: "order", id: 1042, label: "Đơn hàng EPIC-7K3M9X", sublabel: "Mai", href: "/orders?search=EPIC-7K3M9X&record=1042" }]);

  assert.deepEqual(mapLookupItems("shipment", "VTP123456789", [
    { id: 77, tracking: "VTP123456789", customer: "Hùng", shipment_status: "Đang giao" },
  ]), [{ kind: "shipment", id: 77, label: "Vận đơn VTP123456789", sublabel: "Hùng · Đang giao", href: "/shipments?search=VTP123456789&record=77" }]);

  assert.deepEqual(mapLookupItems("shipment", "VTP123456789", undefined), []);
});
