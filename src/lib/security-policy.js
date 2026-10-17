import { createHmac } from "node:crypto";
import { isIP } from "node:net";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Host the request was addressed to. Reverse proxies (Vercel included) may rebuild
// `request.url` from an internal address, so prefer the forwarded/host headers.
function requestHost(request) {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0].trim();
  return forwarded || request.headers.get("host") || new URL(request.url).host;
}

// Resolves the dashboard origin a request is actually served from. Production always
// uses the configured origin (independent of how the platform rewrote request.url);
// local development also accepts loopback origins so `npm run dev` works without
// pointing ADMIN_DASHBOARD_URL at localhost.
export function dashboardOrigin(request, configured, development = false) {
  try {
    if (!configured) return null;
    const expected = new URL(configured).origin;
    if (!development) return expected;
    const candidate = new URL(`${new URL(request.url).protocol}//${requestHost(request)}`).origin;
    return LOOPBACK_HOSTS.has(new URL(candidate).hostname) ? candidate : expected;
  } catch {
    return null;
  }
}

export function isAllowedBrowserRequest(request, configured, development = false) {
  try {
    const expected = dashboardOrigin(request, configured, development);
    if (!expected) return false;
    const origin = request.headers.get("origin");
    const site = request.headers.get("sec-fetch-site");
    if (origin !== null && origin !== expected) return false;
    if (site === "cross-site" || site === "same-site") return false;
    return ["GET", "HEAD"].includes(request.method) || origin === expected;
  } catch {
    return false;
  }
}

export function authSourceFingerprint(request, secret, trustedProxyHeader = "") {
  // Only the header named by EPIC_TRUST_PROXY_IP_HEADER is trusted, and the reverse
  // proxy must overwrite it (nginx: `proxy_set_header X-Real-IP $remote_addr;`).
  // Anything else shares the unknown bucket so a spoofed header cannot split the
  // WordPress rate limit.
  const header = typeof trustedProxyHeader === "string" ? trustedProxyHeader.trim().toLowerCase() : "";
  const forwarded = header ? request.headers.get(header)?.split(",")[0].trim() : "";
  const source = forwarded && isIP(forwarded) ? forwarded : "unknown";
  return createHmac("sha256", secret).update(source).digest("hex");
}

export function contentSecurityPolicy(nonce, development = false, wordpressOrigin = "") {
  const formAction = ["'self'", ...(wordpressOrigin ? [wordpressOrigin] : [])].join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action ${formAction}`,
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
