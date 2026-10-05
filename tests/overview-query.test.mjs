import test from "node:test";
import assert from "node:assert/strict";
import { localToday, normalizeOverviewRange, overviewPresetRange } from "../src/lib/overview-query.js";

test("overview range accepts valid inclusive local dates", () => {
  assert.deepEqual(normalizeOverviewRange({ from: "2026-10-01", to: "2026-10-05" }), { from: "2026-10-01", to: "2026-10-05" });
});

test("overview range rejects impossible and reversed dates", () => {
  assert.throws(() => normalizeOverviewRange({ from: "2026-02-30", to: "2026-03-01" }), /date/i);
  assert.throws(() => normalizeOverviewRange({ from: "2026-10-06", to: "2026-10-05" }), /before/i);
});

test("overview range rejects unbounded reporting windows", () => {
  assert.throws(() => normalizeOverviewRange({ from: "2025-09-01", to: "2026-10-05" }), /366/i);
});

test("overview defaults use the configured local business date", () => {
  assert.equal(localToday("Asia/Ho_Chi_Minh", new Date("2026-10-04T17:30:00.000Z")), "2026-10-05");
});

test("overview presets use inclusive business dates and reject invalid dates", () => {
  assert.deepEqual(overviewPresetRange("today", "2026-10-05"), { from: "2026-10-05", to: "2026-10-05" });
  assert.deepEqual(overviewPresetRange("last7", "2026-10-05"), { from: "2026-09-29", to: "2026-10-05" });
  assert.deepEqual(overviewPresetRange("month", "2026-10-05"), { from: "2026-10-01", to: "2026-10-05" });
  assert.throws(() => overviewPresetRange("today", "2026-02-30"), /date/i);
});
