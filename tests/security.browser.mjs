import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const target = process.env.SECURITY_SMOKE_URL ?? "http://127.0.0.1:3097";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const violations = [];
  const errors = [];
  await page.addInitScript(() => {
    window.__securityViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => window.__securityViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI }));
  });
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(`${target}/login`, { waitUntil: "networkidle" });
  assert.equal(response.status(), 200);
  const policy = response.headers()["content-security-policy"];
  assert.match(policy, /nonce-/);
  assert.doesNotMatch(policy, /unsafe-eval/);
  assert.equal(response.headers()["x-frame-options"], "DENY");
  assert.match(response.headers()["cache-control"], /no-store/);
  await page.getByRole("button", { name: "Tiếp tục với WordPress" }).waitFor();
  assert.ok(await page.evaluate(() => ["light", "dark"].includes(document.documentElement.dataset.theme)), "nonce theme bootstrap executed");
  const scripts = await page.evaluate(() => [...document.querySelectorAll("script")].filter((script) => !script.type || script.type === "text/javascript").map((script) => ({ src: script.src, nonce: script.nonce })));
  assert.ok(scripts.length > 0 && scripts.every((script) => script.nonce), "framework and inline scripts carry CSP nonce");
  violations.push(...await page.evaluate(() => window.__securityViolations));
  assert.deepEqual(violations, [], "login hydrated without CSP violations");
  assert.deepEqual(errors, [], "login hydrated without JavaScript errors");
  const initialNonce = scripts[0].nonce;
  await page.reload({ waitUntil: "networkidle" });
  assert.notEqual(await page.evaluate(() => document.querySelector("script[nonce]").nonce), initialNonce, "nonce is fresh on each response");
  const api = await page.request.get(`${target}/api/dashboard/orders`);
  assert.equal(api.status(), 401);
  assert.match(api.headers()["cache-control"], /no-store/);
  const foreign = await page.request.get(`${target}/api/dashboard/orders`, { headers: { Origin: "https://attacker.invalid" } });
  assert.equal(foreign.status(), 403);
  const csrf = await page.request.post(`${target}/api/dashboard/orders/preview`, { headers: { Origin: "https://attacker.invalid" }, data: {} });
  assert.equal(csrf.status(), 403);
  if (process.env.SECURITY_CHECK_SSO === "1") {
    await page.getByRole("button", { name: "Tiếp tục với WordPress" }).click();
    await page.waitForURL((url) => url.origin === "https://admin.epicroastery.coffee", { timeout: 30000 });
    assert.equal(new URL(page.url()).pathname, "/wp-login.php");
    assert.ok(new URL(page.url()).searchParams.get("redirect_to")?.includes("action=epic_admin_authorize"), "SSO reaches the configured WordPress grant action");
    console.log("Production SSO handoff reached WordPress login without a CSP form-action block.");
  }
  console.log(`Browser CSP, hydration, nonce freshness, API cache and origin checks passed: ${target}`);
} finally {
  await browser.close();
}
