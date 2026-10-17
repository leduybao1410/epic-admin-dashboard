import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, SESSION_COOKIE, LOGIN_ATTEMPT_COOKIE, dashboardCookieOptions, openAuthTransaction } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";
import { authSourceFingerprint, dashboardOrigin } from "@/lib/security-policy";

export async function GET(request: NextRequest) {
  const appUrl = dashboardOrigin(request, process.env.ADMIN_DASHBOARD_URL, process.env.NODE_ENV === "development") ?? new URL(request.url).origin;
  const code = request.nextUrl.searchParams.get("code") ?? "";
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const jar = await cookies();
  const sealed = jar.get(AUTH_COOKIE)?.value;
  if (!sealed || !code || !state) return NextResponse.redirect(new URL("/login?error=expired", appUrl), 303);
  try {
    const txn = openAuthTransaction(sealed) as { state: string; verifier: string; createdAt: number };
    if (Date.now() - txn.createdAt > 10 * 60 * 1000 || state !== txn.state) {
      throw new Error("Invalid dashboard login state");
    }
    const result = await wordpressRequest<{ session: string }>("auth/exchange", {
      method: "POST", body: { code, code_verifier: txn.verifier },
      headers: { "X-Epic-Admin-Source": authSourceFingerprint(request, process.env.EPIC_ADMIN_CLIENT_SECRET ?? "", process.env.VERCEL === "1") },
    });
    const response = NextResponse.redirect(new URL("/", appUrl), 303);
    response.cookies.set(SESSION_COOKIE, result.session, dashboardCookieOptions() as Parameters<typeof response.cookies.set>[2]);
    response.cookies.set(AUTH_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    response.cookies.set(LOGIN_ATTEMPT_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  } catch {
    const response = NextResponse.redirect(new URL("/login?error=denied", appUrl), 303);
    response.cookies.set(AUTH_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  }
}
