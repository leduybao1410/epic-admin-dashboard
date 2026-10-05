import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { isAllowedBrowserRequest, authSourceFingerprint, contentSecurityPolicy, revokeSession } from "../src/lib/security-policy.js";

const origin = "https://ops.epicroastery.coffee";
test("API reads accept ordinary same-origin GETs and reject cross-origin and same-site siblings", () => {
  assert.equal(isAllowedBrowserRequest(new Request(origin + "/api/dashboard/orders"), origin), true);
  for (const other of ["https://attacker.invalid", "https://admin.epicroastery.coffee", "null"]) {
    assert.equal(isAllowedBrowserRequest(new Request(origin, { headers: { Origin: other } }), origin), false);
  }
  for (const site of ["cross-site", "same-site"]) {
    assert.equal(isAllowedBrowserRequest(new Request(origin, { headers: { "Sec-Fetch-Site": site } }), origin), false);
  }
  assert.equal(isAllowedBrowserRequest(new Request(origin), undefined), false);
});
test("mutations need an exact origin even when fetch metadata claims same-origin", () => {
  assert.equal(isAllowedBrowserRequest(new Request(origin, { method: "POST", headers: { "Sec-Fetch-Site": "same-origin" } }), origin), false);
  assert.equal(isAllowedBrowserRequest(new Request(origin, { method: "POST", headers: { Origin: origin } }), origin), true);
  assert.equal(isAllowedBrowserRequest(new Request(origin), "invalid"), false);
});
test("auth source trusts only Vercel's ingress and stores a keyed fingerprint", () => {
  const request = new Request(origin, { headers: { "x-forwarded-for": "203.0.113.10", "x-real-ip": "198.51.100.1" } });
  assert.equal(authSourceFingerprint(request, "secret", false), createHmac("sha256", "secret").update("unknown").digest("hex"));
  assert.equal(authSourceFingerprint(request, "secret", true), createHmac("sha256", "secret").update("203.0.113.10").digest("hex"));
  assert.equal(authSourceFingerprint(new Request(origin, { headers: { "x-forwarded-for": "spoofed" } }), "secret", true), authSourceFingerprint(request, "secret", false));
});
test("production CSP allows only nonce scripts and same-origin connections", () => {
  const policy = contentSecurityPolicy("test-nonce", false);
  assert.match(policy, /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'/);
  assert.match(policy, /connect-src 'self'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /form-action 'self' https:\/\/admin\.epicroastery\.coffee/);
  assert.doesNotMatch(policy, /unsafe-eval/);
  assert.match(contentSecurityPolicy("test-nonce", true), /unsafe-eval/);
});
test("logout distinguishes an expired token from a failed backend revocation", async () => {
  let calls = 0;
  const success = async () => { calls++; };
  assert.equal(await revokeSession(undefined, success), true);
  assert.equal(calls, 0);
  assert.equal(await revokeSession("token", success), true);
  assert.equal(calls, 1);
  assert.equal(await revokeSession("token", async () => { throw { status: 401 }; }), true);
  assert.equal(await revokeSession("token", async () => { throw { status: 503 }; }), false);
  assert.equal(await revokeSession("token", async () => { throw new Error("Network failure"); }), false);
});
