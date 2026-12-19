import type { NextRequest } from "next/server";
import { MailBackendError, errorResponse, guardMailRoute, jsonNoStore, mailSessionToken, mcpMailCall, readJsonBody } from "@/lib/mail-server";
import { validateTemplatePreviewInput } from "@/lib/email-operations.js";

type PreviewResponse = {
  dry_run?: boolean;
  template?: string;
  locale?: string;
  to?: string;
  allowlisted?: boolean;
  subject?: string;
  html?: string;
  text?: string;
  preview_hash?: string;
};

export async function POST(request: NextRequest) {
  const blocked = guardMailRoute(request);
  if (blocked) return blocked;
  try {
    const token = mailSessionToken(request);
    const body = await readJsonBody(request);
    const input = validateTemplatePreviewInput(body);
    const preview = await mcpMailCall<PreviewResponse>(
      token,
      "epic-mail-mcp/send-template",
      { ...input, dry_run: true },
    );
    if (
      !preview ||
      typeof preview.subject !== "string" ||
      typeof preview.html !== "string" ||
      typeof preview.text !== "string" ||
      typeof preview.preview_hash !== "string" ||
      !/^[a-f0-9]{64}$/.test(preview.preview_hash)
    ) {
      throw new MailBackendError("WordPress returned an invalid template preview", 502, "invalid_preview_response");
    }
    return jsonNoStore({
      template: preview.template ?? input.template,
      locale: preview.locale ?? input.locale,
      to: preview.to ?? input.to,
      allowlisted: preview.allowlisted === true,
      subject: preview.subject,
      html: preview.html,
      text: preview.text,
      preview_hash: preview.preview_hash,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
