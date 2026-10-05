import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export function isAllowedBrowserRequest(request, configured) {
  try {
    if (!configured) return false;
    const expected = new URL(configured).origin;
    const origin = request.headers.get("origin");
    const site = request.headers.get("sec-fetch-site");
    if (origin !== null && origin !== expected) return false;
    if (site === "cross-site" || site === "same-site") return false;
    return ["GET", "HEAD"].includes(request.method) || origin === expected;
  } catch {
    return false;
  }
}

export function authSourceFingerprint(request, secret, trustVercel = false) {
  // Vercel overwrites x-forwarded-for at its ingress. Other hosts must not trust it.
  const forwarded = trustVercel ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() : "";
  const source = forwarded && isIP(forwarded) ? forwarded : "unknown";
  return createHmac("sha256", secret).update(source).digest("hex");
}

export function contentSecurityPolicy(nonce, development = false) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://admin.epicroastery.coffee",
    "frame-ancestors 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export async function revokeSession(token, revoke) {
  if (!token) return true;
  try {
    await revoke(token);
    return true;
  } catch (error) {
    return typeof error === "object" && error !== null && "status" in error && error.status === 401;
  }
}
