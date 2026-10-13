import test from "node:test";
import assert from "node:assert/strict";
import { LABEL_SIZES, labelOptions, labelPrintRequest } from "../src/lib/shipment-label.js";

test("label print request carries the chosen size and postage flag", () => {
  assert.deepEqual(labelPrintRequest({ size: "2", showPostage: true }), {
    action: "label",
    label_size: "2",
    show_postage: true,
  });
  assert.deepEqual(labelPrintRequest({ size: "100", showPostage: false }), {
    action: "label",
    label_size: "100",
    show_postage: false,
  });
});

test("label print request defaults a missing size to A5 and coerces postage to boolean", () => {
  assert.deepEqual(labelPrintRequest({}), { action: "label", label_size: "1", show_postage: false });
  assert.deepEqual(labelPrintRequest({ size: "1", showPostage: "yes" }), {
    action: "label",
    label_size: "1",
    show_postage: false,
  });
});

test("label print request rejects an unsupported size", () => {
  assert.throws(() => labelPrintRequest({ size: "3", showPostage: true }), /label size/i);
  assert.throws(() => labelPrintRequest({ size: "a6", showPostage: true }), /label size/i);
});

test("label options expose the three ViettelPost sizes", () => {
  assert.deepEqual(LABEL_SIZES.map((size) => size.value), ["1", "2", "100"]);
});

test("label options use the adapter's saved defaults", () => {
  const options = labelOptions({
    label_options: { sizes: { "1": "A5", "2": "A6", "100": "A7" }, default_size: "100", default_show_postage: false },
  });
  assert.deepEqual(options, {
    sizes: { "1": "A5", "2": "A6", "100": "A7" },
    defaultSize: "100",
    defaultShowPostage: false,
  });
});

test("label options fall back safely when the adapter is old or the record is empty", () => {
  const expected = {
    sizes: { "1": "A5", "2": "A6", "100": "A7" },
    defaultSize: "1",
    defaultShowPostage: true,
  };
  assert.deepEqual(labelOptions(undefined), expected);
  assert.deepEqual(labelOptions({}), expected);
  assert.deepEqual(labelOptions({ label_options: null }), expected);
});

test("label options ignore an unsupported default size", () => {
  const options = labelOptions({ label_options: { default_size: "999", default_show_postage: "no" } });
  assert.equal(options.defaultSize, "1");
  assert.equal(options.defaultShowPostage, true);
});
