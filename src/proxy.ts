import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "@/lib/security-policy";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(32).toString("base64");
  let wordpressOrigin = "";
  try { wordpressOrigin = process.env.WORDPRESS_URL ? new URL(process.env.WORDPRESS_URL).origin : ""; } catch { wordpressOrigin = ""; }
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development", wordpressOrigin);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };
