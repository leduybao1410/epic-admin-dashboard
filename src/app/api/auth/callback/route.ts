import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, SESSION_COOKIE, LOGIN_ATTEMPT_COOKIE, dashboardCookieOptions, openAuthTransaction } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";
import { authSourceFingerprint, dashboardOrigin } from "@/lib/security-policy";

function errorStage(error: unknown) {
  const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
  if (status) return `wp-${status}`;
  const message = error instanceof Error ? error.message : "";
  return message.includes("not configured") ? "config" : "network";
}

function cleared(appUrl: string, error: string, stage: string) {
  const response = NextResponse.redirect(new URL(`/login?error=${error}&stage=${encodeURIComponent(stage)}`, appUrl), 303);
  response.cookies.set(AUTH_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  response.cookies.set(LOGIN_ATTEMPT_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const appUrl = dashboardOrigin(request, process.env.ADMIN_DASHBOARD_URL, process.env.NODE_ENV === "development") ?? new URL(request.url).origin;
  const code = request.nextUrl.searchParams.get("code") ?? "";
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const jar = await cookies();
  const sealed = jar.get(AUTH_COOKIE)?.value;
  if (!sealed || !code || !state) return cleared(appUrl, "expired", "missing");

  let verifier: string;
  try {
    const txn = openAuthTransaction(sealed) as { state: string; verifier: string; createdAt: number };
    if (Date.now() - txn.createdAt > 10 * 60 * 1000 || state !== txn.state) {
      throw new Error("Invalid dashboard login state");
    }
    verifier = txn.verifier;
  } catch (error) {
    console.error("EPIC admin sign-in exchange failed at transaction", error);
    return cleared(appUrl, "denied", "transaction");
  }

  let result: { session: string };
  try {
    result = await wordpressRequest<{ session: string }>("auth/exchange", {
      method: "POST", body: { code, code_verifier: verifier },
      headers: { "X-Epic-Admin-Source": authSourceFingerprint(request, process.env.EPIC_ADMIN_CLIENT_SECRET ?? "", process.env.EPIC_TRUST_PROXY_IP_HEADER ?? "") },
    });
  } catch (error) {
    const stage = errorStage(error);
    console.error(`EPIC admin sign-in exchange failed at ${stage}`, error);
    return cleared(appUrl, "denied", stage);
  }

  const response = NextResponse.redirect(new URL("/", appUrl), 303);
  response.cookies.set(SESSION_COOKIE, result.session, dashboardCookieOptions() as Parameters<typeof response.cookies.set>[2]);
  response.cookies.set(AUTH_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  response.cookies.set(LOGIN_ATTEMPT_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
