const WHOLESALE_STATUSES = new Set(["pending", "approved", "done", "unapproved"]);
const RECIPIENT_FILTERS = new Set(["all", "vi", "en"]);
const COUPON_REDEMPTION_STATUSES = new Set(["active", "removed", "all"]);

function validCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function normalizeCouponRedemptionFilters(input = {}) {
  const from = typeof input.from === "string" ? input.from : "";
  const to = typeof input.to === "string" ? input.to : "";
  if (from && !validCalendarDate(from) || to && !validCalendarDate(to)) throw new Error("Choose valid dates for the redemption report.");
  if (from && to) {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
    if (days <= 0 || days > 366) throw new Error("Choose a date range of at most 366 days.");
  }
  const status = typeof input.status === "string" ? input.status : "all";
  if (!COUPON_REDEMPTION_STATUSES.has(status)) throw new Error("Choose a supported redemption status.");
  const page = Number(input.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 1000000) throw new Error("Choose a valid report page.");
  return {
    ...(from ? { date_from: from } : {}),
    ...(to ? { date_to: to } : {}),
    ...(status !== "all" ? { status } : {}),
    page,
  };
}

export function validateCouponDraft(input) {
  const code = typeof input.code === "string" ? input.code.trim() : "";
  const type = typeof input.discount_type === "string" ? input.discount_type : "";
  const amount = Number(input.amount);
  const status = typeof input.status === "string" ? input.status : "draft";
  if (!code || code.length > 64 || [...code].some((character) => character.charCodeAt(0) < 32)) throw new Error("Enter a coupon code of up to 64 characters.");
  if (!["percent", "fixed_cart", "fixed_product"].includes(type)) throw new Error("Choose a supported coupon discount type.");
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Coupon amount must be non-negative.");
  if (type === "percent" && amount > 100) throw new Error("A percentage discount cannot exceed 100.");
  if (!["draft", "publish"].includes(status)) throw new Error("Coupons can only be saved as drafts or published.");
  if (status === "publish" && input.confirm_publish !== true) throw new Error("Review and confirm before publishing this coupon.");
  return { code, discount_type: type, amount, status };
}

export function validateLeadDeletion(input) {
  if (typeof input.expected_revision !== "string" || !input.expected_revision.trim()) throw new Error("Reload the lead before removing it.");
  if (input.confirm_delete !== true) throw new Error("Confirm the reviewed lead removal.");
  return { expected_revision: input.expected_revision, confirm_delete: true };
}

export function validateWholesaleOrderChange(input) {
  if (Object.hasOwn(input, "payment_status")) throw new Error("Payment status cannot be changed from the dashboard.");
  if (Object.keys(input).some((key) => !["order_status", "cancel_reason"].includes(key))) throw new Error("Only wholesale order status and unapproval reason can be changed here.");
  const status = input.order_status;
  if (typeof status !== "string" || !WHOLESALE_STATUSES.has(status)) throw new Error("Choose a supported wholesale order status.");
  const result = { order_status: status };
  if (status === "unapproved") {
    const reason = typeof input.cancel_reason === "string" ? input.cancel_reason.trim() : "";
    if (!reason || reason.length > 1000) throw new Error("A reason of up to 1,000 characters is required to unapprove this order.");
    result.cancel_reason = reason;
  } else if (typeof input.cancel_reason === "string" && input.cancel_reason.trim()) {
    result.cancel_reason = input.cancel_reason.trim().slice(0, 1000);
  }
  return result;
}

export function validateNewsletterCampaign(input, { sending = false } = {}) {
  if (sending) {
    if (input.confirm_send !== true) throw new Error("Confirm the campaign review before sending.");
    return { confirm_send: true };
  }
  const subject = typeof input.subject_vi === "string" ? input.subject_vi.trim() : "";
  const body = typeof input.body_vi === "string" ? input.body_vi.trim() : "";
  const recipient = typeof input.recipient_filter === "string" ? input.recipient_filter : "all";
  if (!subject || !body.replace(/<[^>]*>/g, "").trim()) throw new Error("Vietnamese subject and body are required.");
  if (!RECIPIENT_FILTERS.has(recipient)) throw new Error("Choose a supported recipient group.");
  return { subject_vi: subject, body_vi: body, recipient_filter: recipient };
}
