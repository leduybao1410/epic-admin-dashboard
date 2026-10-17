import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { isAllowedBrowserRequest, authSourceFingerprint, contentSecurityPolicy, dashboardOrigin, revokeSession } from "../src/lib/security-policy.js";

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
test("development accepts loopback origins while production keeps the configured origin", () => {
  const local = new Request("http://localhost:3000/api/auth/start");
  assert.equal(dashboardOrigin(local, origin, true), "http://localhost:3000");
  assert.equal(dashboardOrigin(local, origin, false), origin);
  assert.equal(dashboardOrigin(new Request("http://127.0.0.1:3000/"), origin, true), "http://127.0.0.1:3000");
  assert.equal(dashboardOrigin(new Request("http://[::1]:3000/"), origin, true), "http://[::1]:3000");
  for (const other of ["http://192.168.1.20:3000/", "https://preview.example/", "https://ops.epicroastery.coffee.evil.example/"]) {
    assert.equal(dashboardOrigin(new Request(other), origin, true), origin);
  }
  assert.equal(dashboardOrigin(local, undefined, true), null);
});
test("production ignores a platform-rewritten request URL and uses the configured origin", () => {
  const proxy = (host) => new Request("https://10.0.0.12:3000/api/dashboard/orders", { headers: { "x-forwarded-host": host } });
  assert.equal(dashboardOrigin(proxy("ops.epicroastery.coffee"), origin, false), origin);
  assert.equal(isAllowedBrowserRequest(proxy("ops.epicroastery.coffee"), origin, false), true);
  assert.equal(dashboardOrigin(proxy("localhost:3000"), origin, false), origin);
  assert.equal(dashboardOrigin(new Request("http://localhost:3000/", { headers: { Host: "localhost:3000" } }), origin, true), "http://localhost:3000");
});
test("development browser requests require the loopback origin, not the configured one", () => {
  const request = new Request("http://localhost:3000/api/dashboard/orders", { headers: { Origin: "http://localhost:3000" } });
  assert.equal(isAllowedBrowserRequest(request, origin, true), true);
  assert.equal(isAllowedBrowserRequest(request, origin, false), false);
  const foreign = new Request("http://localhost:3000/api/dashboard/orders", { headers: { Origin: origin } });
  assert.equal(isAllowedBrowserRequest(foreign, origin, true), false);
  const post = new Request("http://localhost:3000/api/dashboard/orders", { method: "POST", headers: { Origin: "http://localhost:3000" } });
  assert.equal(isAllowedBrowserRequest(post, origin, true), true);
});
test("auth source trusts only the configured proxy address header", () => {
  const digest = (source) => createHmac("sha256", "secret").update(source).digest("hex");
  const request = new Request(origin, { headers: { "x-forwarded-for": "203.0.113.10", "x-real-ip": "198.51.100.1" } });
  assert.equal(authSourceFingerprint(request, "secret"), digest("unknown"));
  assert.equal(authSourceFingerprint(request, "secret", "x-real-ip"), digest("198.51.100.1"));
  assert.equal(authSourceFingerprint(request, "secret", "X-Real-IP"), digest("198.51.100.1"));
  assert.equal(authSourceFingerprint(new Request(origin, { headers: { "x-real-ip": "spoofed" } }), "secret", "x-real-ip"), digest("unknown"));
  assert.equal(authSourceFingerprint(new Request(origin, { headers: { "x-real-ip": "198.51.100.1, 10.0.0.1" } }), "secret", "x-real-ip"), digest("198.51.100.1"));
});
test("production CSP allows only nonce scripts and same-origin connections", () => {
  const policy = contentSecurityPolicy("test-nonce", false, "https://admin.epicroastery.coffee");
  assert.match(policy, /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'/);
  assert.match(policy, /connect-src 'self'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /form-action 'self' https:\/\/admin\.epicroastery\.coffee/);
  assert.doesNotMatch(policy, /unsafe-eval/);
  assert.match(contentSecurityPolicy("test-nonce", true), /unsafe-eval/);
  assert.match(contentSecurityPolicy("test-nonce", false, "http://localhost:8080"), /form-action 'self' http:\/\/localhost:8080/);
  assert.match(contentSecurityPolicy("test-nonce", false), /form-action 'self';/);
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
