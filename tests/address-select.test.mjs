import test from "node:test";
import assert from "node:assert/strict";
import { normalizeVN, filterOptions } from "../src/components/address-select.tsx";

const options = [
  { id: "1", name: "Thành phố Hà Nội" },
  { id: "2", name: "Tỉnh Lâm Đồng" },
  { id: "3", name: "Phường Đà Lạt" },
  { id: "4", name: "Xã Đạ Tẻh" },
  { id: "5", name: "Phường Đa Nhim" },
];

test("Vietnamese names fold diacritics and đ/Đ for matching", () => {
  assert.equal(normalizeVN("Đà Lạt"), "da lat");
  assert.equal(normalizeVN("Hà Nội"), "ha noi");
  assert.equal(normalizeVN("  Đạ Tẻh "), "da teh");
});

test("empty query yields no suggestions", () => {
  assert.deepEqual(filterOptions(options, ""), []);
  assert.deepEqual(filterOptions(options, "   "), []);
});

test("accent-insensitive typing matches the intended place", () => {
  assert.deepEqual(filterOptions(options, "da lat").map((option) => option.name), ["Phường Đà Lạt"]);
  assert.deepEqual(filterOptions(options, "ha noi").map((option) => option.name), ["Thành phố Hà Nội"]);
});

test("prefix matches rank ahead of substring matches", () => {
  const list = [
    { id: "a", name: "Đà Nhim" },
    { id: "b", name: "Xã Đà Nhim" },
    { id: "c", name: "Phường Đà Nhim" },
  ];
  assert.deepEqual(filterOptions(list, "da nhim").map((option) => option.name), ["Đà Nhim", "Xã Đà Nhim", "Phường Đà Nhim"]);
});

test("no match returns an empty list", () => {
  assert.deepEqual(filterOptions(options, "zzzz"), []);
});

test("suggestions are capped at 30", () => {
  const many = Array.from({ length: 80 }, (_, index) => ({ id: String(index), name: `Phường Số ${index}` }));
  assert.equal(filterOptions(many, "phuong").length, 30);
});
