import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCouponRedemptionFilters, validateCouponDraft, validateLeadDeletion, validateWholesaleOrderChange, validateNewsletterCampaign } from "../src/lib/business-workflows.js";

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

test("lead removal requires a reviewed record revision and explicit confirmation", () => {
  assert.deepEqual(validateLeadDeletion({ expected_revision: "rev-1", confirm_delete: true }), { expected_revision: "rev-1", confirm_delete: true });
  assert.throws(() => validateLeadDeletion({ expected_revision: "rev-1", confirm_delete: false }), /confirm/i);
  assert.throws(() => validateLeadDeletion({ confirm_delete: true }), /reload/i);
});
