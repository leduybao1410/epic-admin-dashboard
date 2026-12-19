import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { isAllowedBrowserRequest } from "@/lib/security-policy";

export const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

export class MailBackendError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 503, code?: string) {
    super(message);
    this.name = "MailBackendError";
    this.status = status;
    this.code = code;
  }
}

export function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export function errorResponse(error: unknown) {
  const status =
    typeof error === "object" && error && "status" in error && Number.isInteger(Number((error as { status: unknown }).status))
      ? Number((error as { status: unknown }).status)
      : 503;
  const message = error instanceof Error ? error.message : "WordPress mail request failed";
  const code =
    typeof error === "object" && error && "code" in error && typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : undefined;
  return jsonNoStore({ error: message, ...(code ? { code } : {}) }, status >= 400 && status < 600 ? status : 503);
}

export function guardMailRoute(request: NextRequest): NextResponse | null {
  const allowed = isAllowedBrowserRequest(
    request,
    process.env.ADMIN_DASHBOARD_URL,
    process.env.NODE_ENV === "development",
  );
  if (!allowed) return jsonNoStore({ error: "Invalid request origin" }, 403);
  const token = request.cookies.get(SESSION_COOKIE)?.value?.trim();
  if (!token) return jsonNoStore({ error: "Sign in required" }, 401);
  return null;
}

export function mailSessionToken(request: NextRequest): string {
  const token = request.cookies.get(SESSION_COOKIE)?.value?.trim();
  if (!token) throw new MailBackendError("Sign in required", 401, "not_authenticated");
  return token;
}

export function requireIdempotencyKey(request: NextRequest): string {
  const key = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key)) {
    throw new MailBackendError(
      "A valid Idempotency-Key header (16-128 chars) is required for mail sends.",
      400,
      "idempotency_required",
    );
  }
  return key;
}

export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 1_000_000) {
    throw new MailBackendError("Request body too large", 413, "payload_too_large");
  }
  const raw = await request.text();
  if (raw.length > 1_000_000) {
    throw new MailBackendError("Request body too large", 413, "payload_too_large");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new MailBackendError("Invalid JSON body", 400, "invalid_json");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new MailBackendError("JSON object body is required", 400, "invalid_body");
  }
  return parsed as Record<string, unknown>;
}

type McpResult = { content?: Array<{ type?: string; text?: string }>; isError?: boolean };

export async function mcpMailCall<T>(
  token: string,
  abilityName: string,
  parameters: Record<string, unknown>,
): Promise<T> {
  const root = process.env.WORDPRESS_URL?.replace(/\/$/, "");
  if (!root) {
    throw new MailBackendError("WordPress dashboard connection is not configured", 503, "not_configured");
  }
  let response: Response;
  try {
    response = await fetch(`${root}/wp-json/mcp/mcp-adapter-default-server`, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "X-Epic-Admin-Session": token,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "mcp-adapter-execute-ability",
          arguments: { ability_name: abilityName, parameters },
        },
      }),
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new MailBackendError("WordPress mail service is unreachable", 503, "upstream_unreachable");
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : "WordPress rejected the mail request";
    const code =
      payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string"
        ? payload.code
        : undefined;
    throw new MailBackendError(message, response.status, code);
  }
  const result = payload && typeof payload === "object" && "result" in payload
    ? (payload.result as McpResult | undefined)
    : undefined;
  const text = result?.content?.[0]?.text;
  if (!text) {
    throw new MailBackendError("WordPress returned an empty mail response", 502, "invalid_mcp_response");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new MailBackendError("WordPress returned an invalid mail response", 502, "invalid_mcp_response");
  }
  if (result?.isError) {
    const errorPayload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    const data = errorPayload.data && typeof errorPayload.data === "object"
      ? (errorPayload.data as Record<string, unknown>)
      : {};
    const status = Number(data.status);
    const code = typeof errorPayload.code === "string" ? errorPayload.code : undefined;
    const message =
      typeof errorPayload.message === "string" ? errorPayload.message : "WordPress mail request failed";
    throw new MailBackendError(message, Number.isInteger(status) && status >= 400 ? status : 400, code);
  }
  return parsed as T;
}
