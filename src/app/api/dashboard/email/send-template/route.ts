import type { NextRequest } from "next/server";
import {
  errorResponse,
  guardMailRoute,
  jsonNoStore,
  mailSessionToken,
  mcpMailCall,
  readJsonBody,
  requireIdempotencyKey,
} from "@/lib/mail-server";
import { validateTemplateSendInput } from "@/lib/email-operations.js";

export async function POST(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const token = mailSessionToken(request);
    const idempotencyKey = requireIdempotencyKey(request);
    const body = await readJsonBody(request);
    const input = validateTemplateSendInput(body);
    const result = await mcpMailCall<Record<string, unknown>>(
      token,
      "epic-mail-mcp/send-template",
      { ...input, dry_run: false, idempotency_key: idempotencyKey },
    );
    return jsonNoStore(result);
  } catch (error) {
    return errorResponse(error);
  }
}
