import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
for (const key of ["window", "document", "navigator", "HTMLElement", "Element", "Node", "NodeFilter", "MutationObserver", "CustomEvent", "Event", "MouseEvent", "getComputedStyle"]) {
  Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true });
}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
globalThis.cancelAnimationFrame = clearTimeout;
dom.window.HTMLElement.prototype.scrollIntoView = () => {};
const { render, screen, cleanup, waitFor } = await import("@testing-library/react");
const { default: userEvent } = await import("@testing-library/user-event");
const { DatePicker } = await import("../src/components/date-picker.tsx");

test("calendar selects an allowed date, keeps ISO payloads, and restores trigger focus", async () => {
  const user = userEvent.setup();
  const values = [];
  render(React.createElement(DatePicker, { id: "from", label: "Từ ngày", value: "2026-10-01", min: "2026-10-01", max: "2026-10-05", onChange: (value) => values.push(value) }));
  const trigger = screen.getByRole("button", { name: /Từ ngày.*01\/10\/2026/ });
  await user.click(trigger);
  assert.ok(screen.getByRole("dialog", { name: "Chọn Từ ngày" }));
  assert.ok(screen.getByText("Tháng 10, 2026"));
  const sixth = screen.getByRole("button", { name: /, 6 tháng 10,/i });
  assert.equal(sixth.disabled, true);
  await user.click(screen.getByRole("button", { name: /, 3 tháng 10,/i }));
  assert.deepEqual(values, ["2026-10-03"]);
  await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
  await waitFor(() => assert.equal(document.activeElement, trigger));
  cleanup();
});

test("Escape cancels, arrow keys select dates, and clear emits an empty value", async () => {
  const user = userEvent.setup();
  const values = [];
  render(React.createElement(DatePicker, { id: "expiry", label: "Ngày hết hạn", value: "2026-10-01", onChange: (value) => values.push(value) }));
  const trigger = screen.getByRole("button", { name: /Ngày hết hạn.*01\/10\/2026/ });
  await user.click(trigger);
  await user.keyboard("{Escape}");
  assert.deepEqual(values, []);
  await waitFor(() => assert.equal(document.activeElement, trigger));
  await user.click(trigger);
  await user.keyboard("{ArrowRight}{Enter}");
  assert.deepEqual(values, ["2026-10-02"]);
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "Xóa ngày" }));
  assert.deepEqual(values, ["2026-10-02", ""]);
  cleanup();
});
