import test from "node:test";
import assert from "node:assert/strict";
import { reconciliationOutcomes, reconciliationRequest } from "../src/lib/shipment-reconciliation.js";

test("uncertain booking can only be reconciled as booked or confirmed absent", () => {
  assert.deepEqual(reconciliationOutcomes("book"), ["booked", "not_booked"]);
  assert.deepEqual(reconciliationRequest("book", "booked", "VT123456"), {
    action: "reconcile",
    outcome: "booked",
    tracking: "VT123456",
  });
  assert.deepEqual(reconciliationRequest("book", "booked", "vt123456"), {
    action: "reconcile",
    outcome: "booked",
    tracking: "VT123456",
  });
  assert.deepEqual(reconciliationRequest("book", "not_booked"), {
    action: "reconcile",
    outcome: "not_booked",
  });
  assert.throws(() => reconciliationRequest("book", "booked", 123456), /tracking code/);
  assert.throws(() => reconciliationRequest("book", "booked", "abc"), /tracking code/);
});

test("uncertain cancellation can only be reconciled as cancelled or still active", () => {
  assert.deepEqual(reconciliationOutcomes("cancel"), ["cancelled", "not_cancelled"]);
  assert.deepEqual(reconciliationRequest("cancel", "cancelled"), {
    action: "reconcile",
    outcome: "cancelled",
  });
  assert.throws(() => reconciliationRequest("cancel", "booked"), /Unsupported shipment reconciliation/);
  assert.deepEqual(reconciliationOutcomes("other"), []);
});
