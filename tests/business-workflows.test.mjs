import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCouponRedemptionFilters, validateCouponDraft, validateCouponDraftForSave, couponDraftFromRecord, validateLeadDeletion, validateWholesaleOrderChange, validateNewsletterCampaign, validateManualOrderDraft } from "../src/lib/business-workflows.js";

test("wholesale workflow allows supported order statuses only", () => {
  assert.deepEqual(validateWholesaleOrderChange({ order_status: "approved" }), { order_status: "approved" });
  assert.throws(() => validateWholesaleOrderChange({ order_status: "unknown" }), /status/i);
});

test("unapproving a wholesale order requires a reason", () => {
  assert.throws(() => validateWholesaleOrderChange({ order_status: "unapproved" }), /reason/i);
  assert.deepEqual(validateWholesaleOrderChange({ order_status: "unapproved", cancel_reason: "Thiếu thông tin" }), { order_status: "unapproved", cancel_reason: "Thiếu thông tin" });
});

test("wholesale order can carry a bounded note without changing payment state", () => {
  assert.deepEqual(validateWholesaleOrderChange({ order_status: "approved", cancel_reason: "  Rà soát xong  " }), { order_status: "approved", cancel_reason: "Rà soát xong" });
});

test("wholesale workflow cannot manufacture payment confirmation", () => {
  assert.throws(() => validateWholesaleOrderChange({ payment_status: "PAID" }), /payment/i);
});

test("newsletter drafts require Vietnamese content and a supported recipient group", () => {
  assert.deepEqual(validateNewsletterCampaign({ subject_vi: "Tin mới", body_vi: "<p>Nội dung</p>", recipient_filter: "all" }), { subject_vi: "Tin mới", body_vi: "<p>Nội dung</p>", recipient_filter: "all" });
  assert.throws(() => validateNewsletterCampaign({ subject_vi: "", body_vi: "", recipient_filter: "all" }), /required/i);
  assert.throws(() => validateNewsletterCampaign({ subject_vi: "Tin", body_vi: "Nội dung", recipient_filter: "everyone" }), /recipient/i);
});

test("newsletter sending requires explicit confirmation", () => {
  assert.throws(() => validateNewsletterCampaign({ confirm_send: false }, { sending: true }), /confirm/i);
  assert.deepEqual(validateNewsletterCampaign({ confirm_send: true }, { sending: true }), { confirm_send: true });
});

test("coupon redemption filters normalize pagination and date bounds", () => {
  assert.deepEqual(normalizeCouponRedemptionFilters({ from: "2026-01-01", to: "2026-01-31", status: "active", page: "2" }), {
    date_from: "2026-01-01", date_to: "2026-01-31", status: "active", page: 2,
  });
  assert.throws(() => normalizeCouponRedemptionFilters({ from: "2026-02-30", to: "2026-03-01" }), /valid dates/i);
  assert.throws(() => normalizeCouponRedemptionFilters({ from: "2025-01-01", to: "2026-01-02" }), /366 days/i);
  assert.throws(() => normalizeCouponRedemptionFilters({ status: "pending" }), /status/i);
});

test("coupon drafts validate codes, discount limits and explicit publication review", () => {
  assert.deepEqual(validateCouponDraft({ code: "SPRING20", discount_type: "percent", amount: "20", status: "draft" }), {
    code: "SPRING20", discount_type: "percent", amount: 20, status: "draft",
  });
  assert.throws(() => validateCouponDraft({ code: "", discount_type: "percent", amount: 10 }), /code/i);
  assert.throws(() => validateCouponDraft({ code: "SAVE", discount_type: "percent", amount: 101 }), /100/i);
  assert.throws(() => validateCouponDraft({ code: "SAVE", discount_type: "fixed_cart", amount: -1 }), /non-negative/i);
  assert.throws(() => validateCouponDraft({ code: "SAVE", discount_type: "fixed_cart", amount: 10, status: "publish" }), /confirm/i);
  assert.equal(validateCouponDraft({ code: "SAVE", discount_type: "fixed_cart", amount: 10, status: "publish", confirm_publish: true }).status, "publish");
});

test("coupon publication validation accepts only after the user confirms", () => {
  const coupon = { code: "FREESHIP", discount_type: "fixed_cart", amount: 0, status: "publish" };
  assert.throws(() => validateCouponDraftForSave(coupon, false), /confirm/i);
  assert.deepEqual(validateCouponDraftForSave(coupon, true), { code: "FREESHIP", discount_type: "fixed_cart", amount: 0, status: "publish" });
});

test("coupon edit form omits record identity and revision metadata", () => {
  assert.deepEqual(couponDraftFromRecord({ id: 42, revision: "rev-1", code: "FREESHIP", amount: 0 }), { code: "FREESHIP", amount: 0 });
});

test("lead removal requires a reviewed record revision and explicit confirmation", () => {
  assert.deepEqual(validateLeadDeletion({ expected_revision: "rev-1", confirm_delete: true }), { expected_revision: "rev-1", confirm_delete: true });
  assert.throws(() => validateLeadDeletion({ expected_revision: "rev-1", confirm_delete: false }), /confirm/i);
  assert.throws(() => validateLeadDeletion({ confirm_delete: true }), /reload/i);
});

test("manual direct order requires a named, phone-reachable customer with a structured address", () => {
  const draft = validateManualOrderDraft({
    customer: { first_name: "Lan", last_name: "Nguyễn", phone: "0901234567", email: "", address_1: "12 Lê Lợi", province_name: "TP. Hồ Chí Minh" },
    fulfillment: "courier", shipping_fee: 30000,
    items: [{ product_id: 10, quantity: 2, unit_price: 120000 }],
  });
  assert.equal(draft.fulfillment, "courier");
  assert.equal(draft.shipping_fee, 30000);
  assert.deepEqual(draft.items[0], { kind: "catalog", product_id: 10, variation_id: 0, quantity: 2, unit_price: 120000, override_reason: "" });
  assert.throws(() => validateManualOrderDraft({ customer: { first_name: "", last_name: "", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "HN" }, items: [{ product_id: 1, quantity: 1 }] }), /name/i);
  assert.throws(() => validateManualOrderDraft({ customer: { first_name: "Lan", phone: "abc", address_1: "12 Lê Lợi", province_name: "HN" }, items: [{ product_id: 1, quantity: 1 }] }), /phone/i);
  assert.throws(() => validateManualOrderDraft({ customer: { first_name: "Lan", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "" }, items: [{ product_id: 1, quantity: 1 }] }), /province/i);
});

test("self-delivery forces a zero shipping fee and honors structured address fields", () => {
  const draft = validateManualOrderDraft({
    customer: { first_name: "Bảo", phone: "0900000000", address_1: "1 Nguyễn Huệ", province_name: "Hà Nội", province_id: "01", ward_id: "00001", ward_name: "Phường A" },
    fulfillment: "self", shipping_fee: 50000,
    items: [{ product_id: 5, quantity: 1 }],
  });
  assert.equal(draft.fulfillment, "self");
  assert.equal(draft.shipping_fee, 0);
  assert.equal(draft.customer.province_id, 1);
  assert.equal(draft.customer.ward_id, 1);
  assert.equal(draft.customer.ward_name, "Phường A");
});

test("manual order rejects an empty item list and bad quantities", () => {
  const base = { customer: { first_name: "Lan", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "HN" } };
  assert.throws(() => validateManualOrderDraft({ ...base, items: [] }), /products/i);
  assert.throws(() => validateManualOrderDraft({ ...base, items: [{ product_id: 1, quantity: 0 }] }), /quantity/i);
  assert.throws(() => validateManualOrderDraft({ ...base, items: [{ product_id: 0, quantity: 1 }] }), /product/i);
});

test("manual discount requires a reason and respects the percent bound", () => {
  const base = { customer: { first_name: "Lan", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "HN" }, items: [{ product_id: 1, quantity: 1 }] };
  assert.throws(() => validateManualOrderDraft({ ...base, manual_discount: { enabled: true, type: "percent", value: 10, reason: "" } }), /reason/i);
  assert.throws(() => validateManualOrderDraft({ ...base, manual_discount: { enabled: true, type: "percent", value: 150, reason: "VIP" } }), /discount/i);
  assert.deepEqual(validateManualOrderDraft({ ...base, manual_discount: { enabled: true, type: "fixed", value: 20000, reason: " Khách quen " } }).manual_discount, { type: "fixed", value: 20000, reason: "Khách quen" });
});

test("manual order caps coupons and fee lines and can carry an internal note", () => {
  const draft = validateManualOrderDraft({
    customer: { first_name: "Lan", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "HN" },
    items: [{ product_id: 1, quantity: 1 }],
    coupon_codes: Array.from({ length: 12 }, (_, index) => `CODE${index}`),
    fee_lines: [{ name: "Phí đóng gói", amount: 5000 }],
    note: "Giao buổi chiều",
  });
  assert.equal(draft.coupon_codes.length, 10);
  assert.deepEqual(draft.fee_lines, [{ name: "Phí đóng gói", amount: 5000 }]);
  assert.equal(draft.note, "Giao buổi chiều");
  assert.throws(() => validateManualOrderDraft({
    customer: { first_name: "Lan", phone: "0901234567", address_1: "12 Lê Lợi", province_name: "HN" },
    items: [{ product_id: 1, quantity: 1 }], fee_lines: [{ name: "", amount: 1000 }],
  }), /fee/i);
});
