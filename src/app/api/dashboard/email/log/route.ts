import type { NextRequest } from "next/server";
import { errorResponse, guardMailRoute, jsonNoStore, mailSessionToken, mcpMailCall } from "@/lib/mail-server";
import { validateLogQuery } from "@/lib/email-operations.js";

export async function GET(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const filters = validateLogQuery(request.nextUrl.searchParams);
    const result = await mcpMailCall<Record<string, unknown>>(
      mailSessionToken(request),
      "epic-mail-mcp/get-send-log",
      filters,
    );
    return jsonNoStore(result);
  } catch (error) {
    return errorResponse(error);
  }
}
