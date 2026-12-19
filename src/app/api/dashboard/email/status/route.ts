import type { NextRequest } from "next/server";
import { errorResponse, guardMailRoute, jsonNoStore, mailSessionToken, mcpMailCall } from "@/lib/mail-server";

export async function GET(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const result = await mcpMailCall<Record<string, unknown>>(
      mailSessionToken(request),
      "epic-mail-mcp/get-mailer-status",
      { include_allowlist: true },
    );
    return jsonNoStore(result);
  } catch (error) {
    return errorResponse(error);
  }
}
