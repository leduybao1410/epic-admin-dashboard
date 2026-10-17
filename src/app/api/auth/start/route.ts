import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AUTH_COOKIE, LOGIN_ATTEMPT_COOKIE, loginAttemptCookieOptions, sealAuthTransaction } from "@/lib/session";
import { wordpressRequest, wordpressOrigin } from "@/lib/wordpress";
import { authSourceFingerprint, dashboardOrigin } from "@/lib/security-policy";

function randomVerifier() {
  return randomBytes(32).toString("base64url");
}

function errorStage(error: unknown) {
  const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
  if (status) return `wp-${status}`;
  const message = error instanceof Error ? error.message : "";
  return message.includes("not configured") ? "config" : "network";
}

export async function GET(request: Request) {
  const development = process.env.NODE_ENV === "development";
  const appUrl = dashboardOrigin(request, process.env.ADMIN_DASHBOARD_URL, development);
  if (!appUrl) {
    return NextResponse.json({ error: "Invalid dashboard origin" }, { status: 400 });
  }
  const failed = (stage: string) => NextResponse.redirect(new URL(`/login?error=start&stage=${encodeURIComponent(stage)}`, appUrl), 303);
  const state = randomBytes(32).toString("base64url");
  const verifier = randomVerifier();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const callbackUrl = new URL("/api/auth/callback", appUrl).toString();
  let result: { login_url: string };
  try {
    result = await wordpressRequest<{ login_url: string }>("auth/authorize", {
      method: "POST",
      headers: { "X-Epic-Admin-Source": authSourceFingerprint(request, process.env.EPIC_ADMIN_CLIENT_SECRET ?? "", process.env.EPIC_TRUST_PROXY_IP_HEADER ?? "") },
      body: { state, code_challenge: challenge, callback_url: callbackUrl },
    });
  } catch (error) {
    if (typeof error === "object" && error && "status" in error && error.status === 429) {
      return NextResponse.json({ error: "Too many sign-in attempts. Try again shortly." }, { status: 429, headers: { "Retry-After": "60" } });
    }
    const stage = errorStage(error);
    console.error(`EPIC admin sign-in start failed at ${stage}`, error);
    return failed(stage);
  }
  let loginUrl: URL;
  try {
    loginUrl = new URL(result.login_url);
  } catch {
    console.error("EPIC admin sign-in start failed at response", result);
    return failed("response");
  }
  if (loginUrl.origin !== wordpressOrigin()) {
    console.error(`EPIC admin sign-in start rejected a foreign login origin: ${loginUrl.origin}`);
    return failed("origin");
  }
  const response = NextResponse.redirect(loginUrl, 303);
  try {
    response.cookies.set(AUTH_COOKIE, sealAuthTransaction({ state, verifier, createdAt: Date.now() }), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600,
    });
  } catch (error) {
    console.error("EPIC admin sign-in start failed at key (ADMIN_AUTH_ENCRYPTION_KEY)", error);
    return failed("key");
  }
  response.cookies.set(LOGIN_ATTEMPT_COOKIE, "1", loginAttemptCookieOptions() as Parameters<typeof response.cookies.set>[2]);
  return response;
}
