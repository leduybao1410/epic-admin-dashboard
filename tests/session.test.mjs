import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { dashboardCookieOptions, isValidAuthCallback, LOGIN_ATTEMPT_COOKIE, loginAttemptCookieOptions } from "../src/lib/session.js";
import { openAuthTransaction, sealAuthTransaction } from "../src/lib/session.js";

test("dashboard session cookie is host-only, secure, and inaccessible to browser scripts", () => {
  assert.deepEqual(dashboardCookieOptions(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
});

test("auto-login attempt cookie is host-only, secure, and short-lived", () => {
  assert.equal(LOGIN_ATTEMPT_COOKIE, "__Host-epic-admin-attempt");
  assert.deepEqual(loginAttemptCookieOptions(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
});

test("auth callbacks require an exact configured HTTPS URL", () => {
  assert.equal(isValidAuthCallback("https://ops.epicroastery.coffee/api/auth/callback", "https://ops.epicroastery.coffee/api/auth/callback"), true);
  assert.equal(isValidAuthCallback("https://ops.epicroastery.coffee.evil.test/api/auth/callback", "https://ops.epicroastery.coffee/api/auth/callback"), false);
  assert.equal(isValidAuthCallback("http://ops.epicroastery.coffee/api/auth/callback", "https://ops.epicroastery.coffee/api/auth/callback"), false);
  assert.equal(isValidAuthCallback("not a url", "https://ops.epicroastery.coffee/api/auth/callback"), false);
});

test("authentication transaction is encrypted and tampering is rejected", () => {
  process.env.ADMIN_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const original = { state: "a-state", verifier: "a-verifier" };
  const sealed = sealAuthTransaction(original);
  assert.deepEqual(openAuthTransaction(sealed), original);
  const parts = sealed.split(".");
  parts[1] = `${parts[1][0] === "A" ? "B" : "A"}${parts[1].slice(1)}`;
  assert.throws(() => openAuthTransaction(parts.join(".")));
});

test("authentication transaction rejects missing or malformed encryption keys and malformed tokens", () => {
  const previous = process.env.ADMIN_AUTH_ENCRYPTION_KEY;
  delete process.env.ADMIN_AUTH_ENCRYPTION_KEY;
  assert.throws(() => sealAuthTransaction({ state: "x" }), /is required/);
  process.env.ADMIN_AUTH_ENCRYPTION_KEY = Buffer.from("too short").toString("base64");
  assert.throws(() => sealAuthTransaction({ state: "x" }), /32 bytes/);
  process.env.ADMIN_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  assert.throws(() => openAuthTransaction("bad"), /Invalid authentication transaction/);
  if (previous === undefined) delete process.env.ADMIN_AUTH_ENCRYPTION_KEY;
  else process.env.ADMIN_AUTH_ENCRYPTION_KEY = previous;
});
