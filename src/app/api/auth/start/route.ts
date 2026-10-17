import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AUTH_COOKIE, LOGIN_ATTEMPT_COOKIE, loginAttemptCookieOptions, sealAuthTransaction } from "@/lib/session";
import { wordpressRequest, wordpressOrigin } from "@/lib/wordpress";
import { authSourceFingerprint, dashboardOrigin } from "@/lib/security-policy";

function randomVerifier() {
  return randomBytes(32).toString("base64url");
}

export async function GET(request: Request) {
  const development = process.env.NODE_ENV === "development";
  const appUrl = dashboardOrigin(request, process.env.ADMIN_DASHBOARD_URL, development);
  if (!appUrl) {
    return NextResponse.json({ error: "Invalid dashboard origin" }, { status: 400 });
  }
  const failed = () => NextResponse.redirect(new URL("/login?error=start", appUrl), 303);
  const state = randomBytes(32).toString("base64url");
  const verifier = randomVerifier();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const callbackUrl = new URL("/api/auth/callback", appUrl).toString();
  try {
    const result = await wordpressRequest<{ login_url: string }>("auth/authorize", {
      method: "POST",
      headers: { "X-Epic-Admin-Source": authSourceFingerprint(request, process.env.EPIC_ADMIN_CLIENT_SECRET ?? "", process.env.EPIC_TRUST_PROXY_IP_HEADER ?? "") },
      body: { state, code_challenge: challenge, callback_url: callbackUrl },
    });
    const loginUrl = new URL(result.login_url);
    if (loginUrl.origin !== wordpressOrigin()) {
      return failed();
    }
    const response = NextResponse.redirect(loginUrl, 303);
    response.cookies.set(AUTH_COOKIE, sealAuthTransaction({ state, verifier, createdAt: Date.now() }), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600,
    });
    response.cookies.set(LOGIN_ATTEMPT_COOKIE, "1", loginAttemptCookieOptions() as Parameters<typeof response.cookies.set>[2]);
    return response;
  } catch (error) {
    // Server-side only: surfaces the WordPress rejection reason in Vercel function logs.
    console.error("EPIC admin sign-in start failed", error);
    if (typeof error === "object" && error && "status" in error && error.status === 429) {
      return NextResponse.json({ error: "Too many sign-in attempts. Try again shortly." }, { status: 429, headers: { "Retry-After": "60" } });
    }
    return failed();
  }
}
