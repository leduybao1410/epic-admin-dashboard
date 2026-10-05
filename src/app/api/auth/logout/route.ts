import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";

export async function POST(request: NextRequest) {
  const expected = process.env.ADMIN_DASHBOARD_URL;
  if (!expected || request.headers.get("origin") !== new URL(expected).origin) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await wordpressRequest("auth/revoke", { method: "POST", token }).catch(() => undefined);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
