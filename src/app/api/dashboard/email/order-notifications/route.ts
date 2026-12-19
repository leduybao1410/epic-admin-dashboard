import type { NextRequest } from "next/server";
import { MailBackendError, errorResponse, guardMailRoute, jsonNoStore, mailSessionToken, mcpMailCall, readJsonBody } from "@/lib/mail-server";
import { validateInternalNotificationSettings } from "@/lib/email-operations.js";

export async function GET(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const result = await mcpMailCall<Record<string, unknown>>(
      mailSessionToken(request),
      "epic-mail-mcp/get-order-notification-settings",
      {},
    );
    return jsonNoStore(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  return saveSettings(request);
}

export async function PUT(request: NextRequest) {
  return saveSettings(request);
}

async function saveSettings(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const token = mailSessionToken(request);
    const body = await readJsonBody(request);
    const settings = validateInternalNotificationSettings({ enabled: body.enabled, recipients: body.recipients });
    const expectedRevision = typeof body.expected_revision === "string" ? body.expected_revision.trim() : "";
    if (!/^[a-f0-9]{64}$/.test(expectedRevision)) {
      throw new MailBackendError("Reload the current settings before saving.", 400, "revision_required");
    }
    const result = await mcpMailCall<Record<string, unknown>>(
      token,
      "epic-mail-mcp/update-order-notification-settings",
      { enabled: settings.enabled, recipients: settings.recipients, expected_revision: expectedRevision },
    );
    return jsonNoStore(result);
  } catch (error) {
    return errorResponse(error);
  }
}
