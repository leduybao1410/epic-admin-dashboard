/**
 * Pure validation and formatting helpers for the Email operations page and
 * its same-origin route handlers. The Rust MCP backend re-validates every
 * value, so nothing here is a security boundary on its own.
 */

export const DEFAULT_INTERNAL_RECIPIENT = "leduybao1410@gmail.com";
export const INTERNAL_RECIPIENT_LIMIT = 20;
export const MAIL_TEMPLATES = ["mail-test", "hospitality-hotel-intro"];

export const MAIL_TYPE_OPTIONS = [
  { value: "", label: "Tất cả loại" },
  { value: "test", label: "Thử nghiệm" },
  { value: "template", label: "Mẫu đã duyệt" },
  { value: "order-internal", label: "Đơn hàng nội bộ" },
  { value: "order-confirmation", label: "Xác nhận khách hàng" },
  { value: "order-delivered", label: "Đã giao" },
  { value: "campaign", label: "Chiến dịch" },
];

export const MAIL_STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "sent", label: "Đã gửi" },
  { value: "failed", label: "Lỗi" },
  { value: "denied", label: "Bị từ chối" },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const TEMPLATE_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const RECEIPT_HASH_PATTERN = /^[a-f0-9]{64}$/;
const LOG_TYPE_PATTERN = /^[a-z0-9-]{1,64}$/;
const ORDER_CODE_PATTERN = /^[A-Za-z0-9-]{1,32}$/;

export function isEmail(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Split a textarea/list of addresses on newlines, commas or semicolons. */
export function parseRecipientInput(value) {
  return String(value ?? "")
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Validate + dedupe internal order notification settings.
 * @param {{enabled: unknown, recipients: unknown}} input
 */
export function validateInternalNotificationSettings(input = {}) {
  if (typeof input.enabled !== "boolean") {
    throw new Error("Trạng thái bật/tắt không hợp lệ.");
  }
  if (!Array.isArray(input.recipients)) {
    throw new Error("Danh sách địa chỉ nhận thông báo không hợp lệ.");
  }
  if (input.recipients.length > INTERNAL_RECIPIENT_LIMIT * 2) {
    throw new Error(`Tối đa ${INTERNAL_RECIPIENT_LIMIT} địa chỉ nhận thông báo.`);
  }
  const recipients = [];
  for (const item of input.recipients) {
    if (typeof item !== "string") {
      throw new Error("Mỗi địa chỉ nhận thông báo phải là email.");
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (!isEmail(trimmed)) {
      throw new Error(`Địa chỉ email không hợp lệ: ${trimmed}`);
    }
    const normalized = trimmed.toLowerCase();
    if (!recipients.includes(normalized)) recipients.push(normalized);
  }
  if (recipients.length > INTERNAL_RECIPIENT_LIMIT) {
    throw new Error(`Tối đa ${INTERNAL_RECIPIENT_LIMIT} địa chỉ nhận thông báo.`);
  }
  if (input.enabled && recipients.length === 0) {
    throw new Error("Cần ít nhất một địa chỉ email hợp lệ để bật thông báo đơn hàng nội bộ.");
  }
  return { enabled: input.enabled, recipients };
}

/**
 * Validate the test-email form before calling the BFF route.
 */
export function validateMailTestInput(input = {}) {
  const to = normalizeEmail(input.to);
  if (!isEmail(to)) throw new Error("Nhập địa chỉ email nhận thử hợp lệ.");
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > 200) throw new Error("Ghi chú thử nghiệm tối đa 200 ký tự.");
  return { to, note };
}

function validateVars(raw) {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Biến mẫu phải là đối tượng JSON.");
  }
  const entries = Object.entries(raw);
  if (entries.length > 30) throw new Error("Tối đa 30 biến mẫu.");
  const clean = {};
  for (const [key, value] of entries) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(key)) {
      throw new Error(`Tên biến không hợp lệ: ${key}`);
    }
    if (["__proto__", "constructor", "prototype"].includes(key)) {
      throw new Error(`Tên biến không hợp lệ: ${key}`);
    }
    if (!["string", "number", "boolean"].includes(typeof value)) {
      throw new Error(`Giá trị biến "${key}" phải là chuỗi, số hoặc đúng/sai.`);
    }
    if (typeof value === "string" && value.length > 2000) {
      throw new Error(`Giá trị biến "${key}" tối đa 2000 ký tự.`);
    }
    clean[key] = value;
  }
  return clean;
}

/**
 * Validate input for the preview endpoint.
 */
export function validateTemplatePreviewInput(input = {}) {
  const template = typeof input.template === "string" ? input.template.trim() : "";
  if (!TEMPLATE_PATTERN.test(template)) {
    throw new Error("Chọn một mẫu email đã đăng ký.");
  }
  const locale = input.locale === "en" ? "en" : input.locale === "vi" ? "vi" : "";
  if (!locale) throw new Error("Ngôn ngữ phải là vi hoặc en.");
  const to = normalizeEmail(input.to);
  if (!isEmail(to)) throw new Error("Nhập địa chỉ email nhận hợp lệ.");
  const subjectOverride = typeof input.subject_override === "string" ? input.subject_override.trim() : "";
  if (subjectOverride.length > 255 || /[\r\n]/.test(subjectOverride)) {
    throw new Error("Tiêu đề ghi đè phải là một dòng tối đa 255 ký tự.");
  }
  const replyTo = typeof input.reply_to === "string" ? normalizeEmail(input.reply_to) : "";
  if (replyTo && !isEmail(replyTo)) throw new Error("Reply-To không hợp lệ.");
  const vars = validateVars(input.vars);
  return {
    template,
    locale,
    to,
    vars,
    ...(subjectOverride ? { subject_override: subjectOverride } : {}),
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
}

/**
 * Validate input for the confirmed template-send endpoint.
 */
export function validateTemplateSendInput(input = {}) {
  const preview = validateTemplatePreviewInput(input);
  if (input.confirmed !== true) {
    throw new Error("Xem trước nội dung và xác nhận gửi trước khi thực hiện.");
  }
  const previewHash = typeof input.preview_hash === "string" ? input.preview_hash.trim() : "";
  if (!RECEIPT_HASH_PATTERN.test(previewHash)) {
    throw new Error("Thiếu mã xem trước hợp lệ. Hãy xem trước lại trước khi gửi.");
  }
  return { ...preview, preview_hash: previewHash, confirmed: true };
}

/**
 * Validate log filters. Supports order code, type and status.
 */
export function validateLogQuery(params) {
  const get = (key) => {
    if (params && typeof params.get === "function") return params.get(key) ?? "";
    return params?.[key] ?? "";
  };
  const status = String(get("status") ?? "").trim();
  if (status && !["sent", "failed", "denied"].includes(status)) {
    throw new Error("Trạng thái nhật ký không hợp lệ.");
  }
  const type = String(get("type") ?? "").trim();
  if (type && type !== "all" && !LOG_TYPE_PATTERN.test(type)) {
    throw new Error("Loại email không hợp lệ.");
  }
  const orderCode = String(get("order_code") || get("order") || "").trim();
  if (orderCode && !ORDER_CODE_PATTERN.test(orderCode)) {
    throw new Error("Mã đơn hàng không hợp lệ.");
  }
  const limitText = String(get("limit") ?? "").trim();
  const offsetText = String(get("offset") ?? "").trim();
  const rawLimit = limitText ? Number(limitText) : 20;
  const rawOffset = offsetText ? Number(offsetText) : 0;
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.trunc(rawLimit))) : 20;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0;
  return {
    limit,
    offset,
    ...(status ? { status } : {}),
    ...(type && type !== "all" ? { type } : {}),
    ...(orderCode ? { order_code: orderCode } : {}),
  };
}

export function formatMailTimestamp(value) {
  if (!value) return "—";
  const text = String(value);
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text) ? `${text.replace(" ", "T")}Z` : text;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return text;
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export function mailTypeLabel(type) {
  return MAIL_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? type ?? "—";
}

export function mailStatusLabel(status) {
  return MAIL_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status ?? "—";
}
