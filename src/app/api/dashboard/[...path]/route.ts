import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";
import { wordpressRequest } from "@/lib/wordpress";
import { isAllowedBrowserRequest } from "@/lib/security-policy";

const resources = new Set(["orders", "shipments", "products", "customers", "content", "leads", "reviews", "wholesale-orders", "costs", "distributors", "coupons", "newsletter", "ledger"]);
const roots = new Set(["overview", "health", "audit"]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, params, "GET");
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, params, "POST");
}
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, params, "PATCH");
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(request, params, "DELETE");
}

async function forward(request: NextRequest, params: Promise<{ path: string[] }>, method: string) {
  const expected = process.env.ADMIN_DASHBOARD_URL;
  if (!isAllowedBrowserRequest(request, expected, process.env.NODE_ENV === "development")) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }
  const { path } = await params;
  if (!path.length || path.length > 4 || path.some((segment) => !/^[a-z0-9-]+$/i.test(segment))) {
    return NextResponse.json({ error: "Unknown dashboard route" }, { status: 404 });
  }
  const [resource, id, action] = path;
  const productChange = resource === "product-change" && ["preview", "apply"].includes(id ?? "");
  const productVariations = path.length === 3 && resource === "products" && /^\d+$/.test(id ?? "") && action === "variations";
  const productVariation = path.length === 4 && resource === "products" && /^\d+$/.test(id ?? "") && action === "variations" && /^\d+$/.test(path[3]);
  const shipmentAction = resource === "shipments" && /^\d+$/.test(id ?? "") && action === "action";
  const wholesaleSettings = path.length === 2 && resource === "wholesale" && id === "settings";
  const financeExport = path.length === 2 && resource === "finance" && id === "export";
  const couponRedemptions = path.length === 2 && resource === "coupons" && id === "redemptions";
  const couponCreate = path.length === 1 && resource === "coupons" && method === "POST";
  const campaignCollection = path.length === 2 && resource === "newsletter" && id === "campaigns";
  const campaignItem = resource === "newsletter" && id === "campaigns" && /^\d+$/.test(action ?? "") && path.length === 3;
  const campaignSend = resource === "newsletter" && id === "campaigns" && /^\d+$/.test(action ?? "") && path[3] === "send" && path.length === 4;
  const orderPreview = path.length === 2 && resource === "orders" && id === "preview";
  const orderApply = path.length === 2 && resource === "orders" && id === "apply";
  const addressProvinces = path.length === 2 && resource === "address" && id === "provinces";
  const addressWards = path.length === 2 && resource === "address" && id === "wards";
  const shippingQuote = path.length === 2 && resource === "shipping" && id === "quote";
  const supportList = path.length === 2 && resource === "support" && id === "conversations";
  const supportRoot = path.length === 2 && resource === "support" && ["summary", "health"].includes(id ?? "");
  const supportExport = path.length === 2 && resource === "support" && id === "export";
  const supportConversation = path.length === 3 && resource === "support" && id === "conversations" && /^\d+$/.test(action ?? "");
  const supportConversationAction = path.length === 4 && resource === "support" && id === "conversations" && /^\d+$/.test(action ?? "") && ["read", "notes"].includes(path[3]);
  const faqCollection = path.length === 1 && resource === "faqs";
  const faqItem = path.length === 2 && resource === "faqs" && /^\d+$/.test(id ?? "");
  const faqAction = path.length === 3 && resource === "faqs" && /^\d+$/.test(id ?? "") && ["publish", "unpublish"].includes(action ?? "");
  const faqMeta = path.length === 2 && resource === "faqs" && ["bundle", "rebuild", "import-preview", "import", "reorder", "translate"].includes(id ?? "");
  const faqMetaRead = faqMeta && ["bundle", "import-preview"].includes(id ?? "");
  const faqMetaWrite = faqMeta && ["rebuild", "import", "reorder", "translate"].includes(id ?? "");
  const seoState = path.length === 2 && resource === "seo" && id === "state";
  const seoControls = path.length === 2 && resource === "seo" && id === "controls";
  const mailCampaigns = resource === "mail-campaigns";
  const mailCampaignCollection = mailCampaigns && path.length === 1;
  const mailCampaignTemplates = mailCampaigns && path.length === 2 && id === "templates";
  const mailCampaignSample = mailCampaigns && path.length === 2 && id === "sample";
  const mailCampaignTemplatePreview = mailCampaigns && path.length === 3 && id === "templates" && action === "preview";
  const mailCampaignTemplateItem = mailCampaigns && path.length === 3 && id === "templates" && /^\d+$/.test(action ?? "");
  const mailCampaignItem = mailCampaigns && path.length === 2 && /^\d+$/.test(id ?? "");
  const mailCampaignRecipients = mailCampaigns && path.length === 3 && /^\d+$/.test(id ?? "") && action === "recipients";
  const mailCampaignRecipient = mailCampaigns && path.length === 4 && /^\d+$/.test(id ?? "") && action === "recipients" && /^\d+$/.test(path[3]);
  const mailCampaignExport = mailCampaigns && path.length === 3 && /^\d+$/.test(id ?? "") && action === "export";
  const mailCampaignAction = mailCampaigns && path.length === 3 && /^\d+$/.test(id ?? "") && ["send", "test", "pause", "resume", "cancel", "retry-failed"].includes(action ?? "");
  const mailCampaignRoute = mailCampaignCollection || mailCampaignTemplates || mailCampaignSample || mailCampaignTemplatePreview || mailCampaignTemplateItem || mailCampaignItem || mailCampaignRecipients || mailCampaignRecipient || mailCampaignExport || mailCampaignAction;
  const recordRoute = resources.has(resource) && (!id || /^\d+$/.test(id)) && !action;
  if (!roots.has(resource) && !seoState && !seoControls && !productChange && !productVariations && !productVariation && !shipmentAction && !wholesaleSettings && !financeExport && !couponRedemptions && !couponCreate && !campaignCollection && !campaignItem && !campaignSend && !orderPreview && !orderApply && !addressProvinces && !addressWards && !shippingQuote && !supportList && !supportRoot && !supportExport && !supportConversation && !supportConversationAction && !mailCampaignRoute && !faqCollection && !faqItem && !faqAction && !faqMeta && !recordRoute) {
    return NextResponse.json({ error: "Unknown dashboard route" }, { status: 404 });
  }
  if (roots.has(resource) && (id || method !== "GET")) return NextResponse.json({ error: "Unsupported dashboard action" }, { status: 404 });
  const allowed = (roots.has(resource) && method === "GET") || (recordRoute && (method === "GET" || (Boolean(id) && ["PATCH", "DELETE"].includes(method)))) || (couponCreate && method === "POST") || (productChange && method === "POST") || ((productVariations || productVariation || financeExport || couponRedemptions || addressProvinces || addressWards || supportList || supportRoot || supportExport) && method === "GET") || (supportConversation && ["GET", "PATCH", "DELETE"].includes(method)) || (supportConversationAction && (path[3] === "read" ? method === "POST" : ["GET", "POST"].includes(method))) || (shipmentAction && method === "POST") || (wholesaleSettings && ["GET", "PATCH"].includes(method)) || (campaignCollection && ["GET", "POST"].includes(method)) || (campaignItem && ["GET", "PATCH"].includes(method)) || (campaignSend && method === "POST") || (shippingQuote && method === "POST") || ((orderPreview || orderApply) && method === "POST") || (mailCampaignCollection && ["GET", "POST"].includes(method)) || (mailCampaignTemplates && ["GET", "POST"].includes(method)) || (mailCampaignSample && method === "GET") || (mailCampaignTemplatePreview && method === "POST") || (mailCampaignTemplateItem && ["GET", "PATCH", "DELETE"].includes(method)) || (mailCampaignItem && ["GET", "PATCH", "DELETE"].includes(method)) || (mailCampaignRecipients && ["GET", "POST"].includes(method)) || (mailCampaignRecipient && method === "PATCH") || (mailCampaignExport && method === "GET") || (mailCampaignAction && method === "POST") || (faqCollection && ["GET", "POST"].includes(method)) || (faqItem && ["GET", "PATCH", "DELETE"].includes(method)) || (faqAction && method === "POST") || (faqMetaRead && method === "GET") || (faqMetaWrite && method === "POST") || (seoState && method === "GET") || (seoControls && method === "POST");
  if (!allowed) return NextResponse.json({ error: "Unsupported dashboard action" }, { status: 405 });
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const wpPath = roots.has(resource) ? resource : seoState || seoControls ? `seo/${id}` : mailCampaignRoute ? path.join("/") : supportList ? "support/conversations" : supportRoot || supportExport ? `support/${id}` : supportConversation ? `support/conversations/${action}` : supportConversationAction ? `support/conversations/${action}/${path[3]}` : faqCollection ? "faqs" : faqItem ? `faqs/${id}` : faqAction ? `faqs/${id}/${action}` : faqMeta ? `faqs/${id}` : productChange ? `products/change/${id}` : productVariations ? `products/${id}/variations` : productVariation ? `products/${id}/variations/${path[3]}` : shipmentAction ? `shipments/${id}/action` : wholesaleSettings ? "wholesale/settings" : financeExport ? "finance/export" : couponRedemptions ? "coupons/redemptions" : couponCreate ? "coupons" : campaignCollection ? "newsletter/campaigns" : campaignItem ? `newsletter/campaigns/${action}` : campaignSend ? `newsletter/campaigns/${action}/send` : orderPreview ? "orders/preview" : orderApply ? "orders/apply" : addressProvinces ? "address/provinces" : addressWards ? "address/wards" : shippingQuote ? "shipping/quote" : `records/${resource}${id ? `/${id}` : ""}`;
  const query = request.nextUrl.searchParams.toString();
  let body: unknown;
  if (method !== "GET") {
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 1_000_000) return NextResponse.json({ error: "Request body too large" }, { status: 413 });
    body = await request.json().catch(() => null);
  }
  try {
    const forwardedHeaders: Record<string, string> = {};
    const idempotency = request.headers.get("idempotency-key");
    if (idempotency && (shipmentAction || couponCreate || orderApply || campaignCollection && method === "POST" || campaignSend || mailCampaigns && method !== "GET")) forwardedHeaders["Idempotency-Key"] = idempotency;
    const response = await wordpressRequest(`${wpPath}${query ? `?${query}` : ""}`, { method, token, body, headers: forwardedHeaders });
    if (mailCampaignExport || mailCampaignSample) {
      const exportPayload = response as { filename?: string; content_type?: string; data_base64?: string };
      if (!exportPayload.filename || !exportPayload.data_base64 || !/^epic-mail-campaign-(?:\d+-\d{4}-\d{2}-\d{2}|sample)\.csv$/.test(exportPayload.filename)) return NextResponse.json({ error: "Invalid campaign export response" }, { status: 502 });
      return new NextResponse(Buffer.from(exportPayload.data_base64, "base64"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${exportPayload.filename}"`, "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie" } });
    }
    if (financeExport) {
      const exportPayload = response as { filename?: string; data_base64?: string };
      if (!exportPayload.filename || !exportPayload.data_base64 || !/^[A-Za-z0-9._-]+\.csv$/.test(exportPayload.filename)) return NextResponse.json({ error: "Invalid finance export response" }, { status: 502 });
      return new NextResponse(Buffer.from(exportPayload.data_base64, "base64"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${exportPayload.filename}"`, "Cache-Control": "no-store" } });
    }
    if (supportExport) {
      const exportPayload = response as { filename?: string; content_type?: string; data_base64?: string };
      if (!exportPayload.filename || !exportPayload.data_base64 || !/^epic-support-(?:backup|training)-\d{4}-\d{2}-\d{2}\.(?:json|jsonl)$/.test(exportPayload.filename) || !["application/json", "application/x-ndjson"].includes(exportPayload.content_type ?? "")) return NextResponse.json({ error: "Invalid support export response" }, { status: 502 });
      const contentType = exportPayload.content_type as "application/json" | "application/x-ndjson";
      return new NextResponse(Buffer.from(exportPayload.data_base64, "base64"), { headers: { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${exportPayload.filename}"`, "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie" } });
    }
    return NextResponse.json(response, supportList || supportRoot || supportConversation || supportConversationAction
      ? { headers: { "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie" } }
      : undefined);
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 503;
    const message = error instanceof Error ? error.message : "WordPress request failed";
    const payload = typeof error === "object" && error && "payload" in error ? error.payload : null;
    const code = payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string" && /^[a-z0-9_]{1,80}$/.test(payload.code)
      ? payload.code
      : undefined;
    return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status: Number.isInteger(status) ? status : 503 });
  }
}
