import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";
import { isAllowedBrowserRequest, revokeSession } from "@/lib/security-policy";

export async function POST(request: NextRequest) {
  const expected = process.env.ADMIN_DASHBOARD_URL;
  if (!isAllowedBrowserRequest(request, expected, process.env.NODE_ENV === "development")) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const revoked = await revokeSession(token, (value: string) => wordpressRequest("auth/revoke", { method: "POST", token: value }));
  if (!revoked) console.error("EPIC admin server session revocation failed");
  const response = NextResponse.json(revoked ? { ok: true } : { error: "Server session revocation failed. Revoke dashboard sessions in WordPress." }, { status: revoked ? 200 : 503 });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
