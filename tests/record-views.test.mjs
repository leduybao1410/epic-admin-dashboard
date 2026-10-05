import test from "node:test";
import assert from "node:assert/strict";
import { columnsForResource, readVisibleColumns, recordViews, writeVisibleColumns } from "../src/lib/record-views.js";

test("record views use stable resource-specific column order", () => {
  const row = { status: "processing", number: "1042", date: "2026-10-05", customer: "Mai", total: "120000", payment_method: "Bank transfer", email: "x@example.com" };
  assert.deepEqual(columnsForResource("orders", row), ["number", "customer", "date", "total", "payment_method", "status"]);
  assert.deepEqual(columnsForResource("customers", row), ["email"]);
});

test("every dashboard record resource has explicit visible columns", () => {
  for (const resource of ["orders", "shipments", "products", "customers", "leads", "content", "wholesale-orders", "coupons", "newsletter", "reviews", "costs", "distributors", "ledger"]) {
    assert.ok(recordViews[resource]?.columns.length, `${resource} has columns`);
  }
});

test("column preferences are resource-scoped and ignore unknown or empty values", () => {
  const storage = new Map();
  const adapter = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const defaults = recordViews.orders.columns;
  writeVisibleColumns(adapter, "orders", ["number", "status", "unknown"]);
  assert.deepEqual(readVisibleColumns(adapter, "orders", defaults), ["number", "status"]);
  assert.deepEqual(readVisibleColumns(adapter, "customers", defaults), defaults);
  writeVisibleColumns(adapter, "orders", []);
  assert.deepEqual(readVisibleColumns(adapter, "orders", defaults), defaults);
});
