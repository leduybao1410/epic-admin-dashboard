import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AUTH_COOKIE, sealAuthTransaction } from "@/lib/session";
import { wordpressRequest, wordpressOrigin } from "@/lib/wordpress";

function randomVerifier() {
  return randomBytes(32).toString("base64url");
}

export async function GET(request: Request) {
  const appUrl = process.env.ADMIN_DASHBOARD_URL;
  if (!appUrl || new URL(request.url).origin !== new URL(appUrl).origin) {
    return NextResponse.json({ error: "Invalid dashboard origin" }, { status: 400 });
  }
  const state = randomBytes(32).toString("base64url");
  const verifier = randomVerifier();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const callbackUrl = new URL("/api/auth/callback", appUrl).toString();
  try {
    const result = await wordpressRequest<{ login_url: string }>("auth/authorize", {
      method: "POST",
      body: { state, code_challenge: challenge, callback_url: callbackUrl },
    });
    const loginUrl = new URL(result.login_url);
    if (loginUrl.origin !== wordpressOrigin()) {
      return NextResponse.json({ error: "WordPress returned an invalid login destination" }, { status: 502 });
    }
    const response = NextResponse.redirect(loginUrl, 303);
    response.cookies.set(AUTH_COOKIE, sealAuthTransaction({ state, verifier, createdAt: Date.now() }), {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Could not start administrator sign-in" }, { status: 503 });
  }
}
