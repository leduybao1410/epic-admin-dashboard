import test from "node:test";
import assert from "node:assert/strict";
import { getThemePreference, resolveTheme, setThemePreference } from "../src/lib/ui-preferences.js";

test("theme preference supports system, light, and dark without leaking storage errors", () => {
  const storage = new Map();
  const adapter = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  assert.equal(getThemePreference(adapter), "system");
  setThemePreference(adapter, "dark");
  assert.equal(getThemePreference(adapter), "dark");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  storage.set("epic-admin-theme", "solarized");
  assert.equal(getThemePreference(adapter), "system");
});

test("theme preference writes tolerate unavailable browser storage", () => {
  const storage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(getThemePreference(storage), "system");
  assert.doesNotThrow(() => setThemePreference(storage, "dark"));
});
