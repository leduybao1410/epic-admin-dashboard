import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_INTERNAL_RECIPIENT,
  formatMailTimestamp,
  mailStatusLabel,
  mailTypeLabel,
  parseRecipientInput,
  validateInternalNotificationSettings,
  validateLogQuery,
  validateMailTestInput,
  validateTemplatePreviewInput,
  validateTemplateSendInput,
} from "../src/lib/email-operations.js";

test("default internal recipient is the Gmail address prefilled by the settings UI", () => {
  assert.equal(DEFAULT_INTERNAL_RECIPIENT, "leduybao1410@gmail.com");
});

test("parseRecipientInput accepts newline, comma and semicolon lists", () => {
  assert.deepEqual(parseRecipientInput(" A@example.com\n\nb@example.com; c@example.com, "), [
    "A@example.com",
    "b@example.com",
    "c@example.com",
  ]);
  assert.deepEqual(parseRecipientInput(""), []);
});

test("internal notification settings validate, dedupe and require a recipient to enable", () => {
  const saved = validateInternalNotificationSettings({
    enabled: true,
    recipients: [" Ops@Example.com ", "ops@example.com", "second@example.com"],
  });
  assert.deepEqual(saved, {
    enabled: true,
    recipients: ["ops@example.com", "second@example.com"],
  });
  assert.deepEqual(
    validateInternalNotificationSettings({ enabled: false, recipients: [] }),
    { enabled: false, recipients: [] },
  );
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: true, recipients: ["", "  "] }),
    /ít nhất một địa chỉ/i,
  );
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: false, recipients: ["not-an-email"] }),
    /không hợp lệ/i,
  );
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: "yes", recipients: [] }),
    /bật\/tắt/i,
  );
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: false, recipients: "a@example.com" }),
    /danh sách/i,
  );
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: false, recipients: [123] }),
    /email/i,
  );
});

test("internal notification settings cap the recipient list after dedupe", () => {
  const many = Array.from({ length: 21 }, (_, index) => `ops${index}@example.com`);
  assert.throws(
    () => validateInternalNotificationSettings({ enabled: true, recipients: many }),
    /Tối đa 20/,
  );
  const duplicates = Array.from({ length: 25 }, (_, index) => `OPS${index % 20}@example.com`);
  // 25 entries but only 20 unique valid recipients after dedupe.
  assert.equal(validateInternalNotificationSettings({ enabled: true, recipients: duplicates }).recipients.length, 20);
});

test("mail test validation requires a valid recipient and bounded note", () => {
  assert.deepEqual(validateMailTestInput({ to: " QA@Example.com ", note: " check " }), {
    to: "qa@example.com",
    note: "check",
  });
  assert.throws(() => validateMailTestInput({ to: "broken" }), /email/i);
  assert.throws(() => validateMailTestInput({ to: "qa@example.com", note: "x".repeat(201) }), /200/);
});

test("template preview validation enforces registered slug, locale, recipient and vars", () => {
  const input = validateTemplatePreviewInput({
    template: "hospitality-hotel-intro",
    locale: "en",
    to: " QA@Example.com ",
    subject_override: " Hello ",
    reply_to: "reply@example.com",
    vars: { name: "Lan", count: 2, active: true },
  });
  assert.deepEqual(input, {
    template: "hospitality-hotel-intro",
    locale: "en",
    to: "qa@example.com",
    vars: { name: "Lan", count: 2, active: true },
    subject_override: "Hello",
    reply_to: "reply@example.com",
  });
  assert.throws(
    () => validateTemplatePreviewInput({ template: "<script>", locale: "vi", to: "qa@example.com" }),
    /mẫu email/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "fr", to: "qa@example.com" }),
    /Ngôn ngữ/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "bad" }),
    /email/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", subject_override: "a\nb" }),
    /một dòng/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", reply_to: "bad" }),
    /Reply-To/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", vars: ["x"] }),
    /JSON/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", vars: { "bad key": "x" } }),
    /Tên biến/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", vars: { nested: { a: 1 } } }),
    /chuỗi, số/i,
  );
  assert.throws(
    () => validateTemplatePreviewInput({ template: "mail-test", locale: "vi", to: "qa@example.com", vars: { note: "x".repeat(2001) } }),
    /2000/,
  );
});

test("confirmed template send requires explicit confirmation and a preview hash", () => {
  const base = {
    template: "hospitality-hotel-intro",
    locale: "vi",
    to: "qa@example.com",
    vars: { name: "Lan" },
  };
  assert.throws(() => validateTemplateSendInput(base), /xác nhận/i);
  assert.throws(
    () => validateTemplateSendInput({ ...base, confirmed: true }),
    /xem trước/i,
  );
  assert.throws(
    () => validateTemplateSendInput({ ...base, confirmed: true, preview_hash: "abc" }),
    /xem trước/i,
  );
  const hash = "a".repeat(64);
  const result = validateTemplateSendInput({ ...base, confirmed: true, preview_hash: hash });
  assert.equal(result.confirmed, true);
  assert.equal(result.preview_hash, hash);
  assert.equal(result.template, "hospitality-hotel-intro");
});

test("log filters validate order code, type, status and pagination bounds", () => {
  const filters = validateLogQuery(
    new URLSearchParams({
      order_code: "EPIC-ABC123",
      type: "order-internal",
      status: "sent",
      limit: "500",
      offset: "-5",
    }),
  );
  assert.deepEqual(filters, {
    limit: 200,
    offset: 0,
    status: "sent",
    type: "order-internal",
    order_code: "EPIC-ABC123",
  });
  assert.deepEqual(validateLogQuery({ order: "123" }), {
    limit: 20,
    offset: 0,
    order_code: "123",
  });
  assert.throws(() => validateLogQuery({ status: "weird" }), /Trạng thái/i);
  assert.throws(() => validateLogQuery({ type: "<script>" }), /Loại email/i);
  assert.throws(() => validateLogQuery({ order_code: "bad code" }), /Mã đơn hàng/i);
});

test("display helpers format timestamps and known labels", () => {
  assert.equal(formatMailTimestamp(""), "—");
  assert.equal(formatMailTimestamp("2026-12-19 01:02:03").includes("2026"), true);
  assert.equal(formatMailTimestamp("not-a-date"), "not-a-date");
  assert.equal(mailTypeLabel("order-internal"), "Đơn hàng nội bộ");
  assert.equal(mailStatusLabel("sent"), "Đã gửi");
  assert.equal(mailTypeLabel("unknown-type"), "unknown-type");
});
