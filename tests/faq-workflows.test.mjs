import assert from "node:assert/strict";
import test from "node:test";
import {
  FAQ_GROUPS,
  FAQ_TRANSLATE_TARGETS,
  applyTranslations,
  faqTranslationSource,
  FAQ_LOCALES,
  emptyFaqDraft,
  faqBundleSummary,
  faqCompleteness,
  faqDisplayTitle,
  faqDraftFromRecord,
  faqGroupUrl,
  faqListQuery,
  faqSavePayload,
  validateFaqDraft,
} from "../src/lib/faq-workflows.js";

function completeDraft() {
  const draft = emptyFaqDraft();
  for (const locale of FAQ_LOCALES) {
    draft.translations[locale] = { question: `Question ${locale}`, answer: `Answer ${locale}` };
  }
  return draft;
}

test("an empty FAQ draft reports every locale as missing", () => {
  const draft = emptyFaqDraft();
  assert.deepEqual(faqCompleteness(draft).missing, FAQ_LOCALES);
  assert.deepEqual(faqCompleteness(draft).filled, []);
  assert.match(validateFaqDraft(draft).join(" "), /ít nhất một ngôn ngữ/);
});

test("saving a draft accepts a partial translation set", () => {
  const draft = emptyFaqDraft();
  draft.translations.vi = { question: "Giờ mở cửa?", answer: "8:00–17:00." };
  assert.deepEqual(validateFaqDraft(draft), []);
  assert.deepEqual(faqCompleteness(draft).filled, ["vi"]);
});

test("a half-translated locale is rejected instead of silently dropped", () => {
  const draft = emptyFaqDraft();
  draft.translations.vi = { question: "Giờ mở cửa?", answer: "" };
  const errors = validateFaqDraft(draft);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Tiếng Việt/);
});

test("publishing requires all seven translations", () => {
  const draft = completeDraft();
  assert.deepEqual(validateFaqDraft(draft, { publishing: true }), []);
  draft.translations.ja = { question: "", answer: "" };
  const errors = validateFaqDraft(draft, { publishing: true });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /7 ngôn ngữ/);
  assert.match(errors[0], /日本語/);
});

test("length limits are enforced per locale", () => {
  const draft = completeDraft();
  draft.translations.en = { question: "q".repeat(301), answer: "ok" };
  assert.match(validateFaqDraft(draft).join(" "), /300 ký tự/);
});

test("the save payload keeps every locale so cleared translations are removed", () => {
  const draft = completeDraft();
  draft.translations.ko = { question: "  ", answer: "  " };
  const payload = faqSavePayload(draft);
  assert.equal(payload.group, "home");
  assert.equal(payload.translations.ko.question, "");
  assert.equal(payload.translations.en.question, "Question en");
  assert.deepEqual(Object.keys(payload.translations), FAQ_LOCALES);
});

test("records round-trip into editable drafts without losing locales", () => {
  const draft = faqDraftFromRecord({
    id: 12,
    group: "wholesale",
    position: 3,
    site_visible: false,
    bot_visible: true,
    revision: 7,
    status: "published",
    missing_locales: ["ja"],
    translations: { vi: { question: "Sỉ?", answer: "Có." }, en: { question: "Wholesale?", answer: "Yes." } },
  });
  assert.equal(draft.id, 12);
  assert.equal(draft.group, "wholesale");
  assert.equal(draft.translations.ja.question, "");
  assert.equal(draft.translations.vi.answer, "Có.");
  assert.deepEqual(faqCompleteness(draft).missing, FAQ_LOCALES.filter((locale) => locale !== "vi" && locale !== "en"));
});

test("list queries are stable and bounded", () => {
  assert.equal(faqListQuery({}), "page=1&per_page=25");
  assert.equal(faqListQuery({ status: "published", group: "coffee", lang: "ja", search: " rang ", page: 2, per_page: 50 }), "status=published&group=coffee&lang=ja&search=rang&page=2&per_page=50");
});

test("bundle summaries surface truncation and byte size", () => {
  assert.equal(faqBundleSummary(null).tone, "pending");
  const summary = faqBundleSummary({ item_count: 34, bytes: 8123, truncated: true, version: "abc" });
  assert.match(summary.label, /34 FAQ/);
  assert.match(summary.label, /đã cắt bớt/);
  assert.equal(summary.tone, "pending");
  assert.equal(summary.version, "abc");
});

test("group URLs and display titles are safe fallbacks", () => {
  assert.equal(faqGroupUrl("home", "vi"), "/vi");
  assert.equal(faqGroupUrl("wholesale", "en"), "/en/wholesale");
  assert.equal(faqGroupUrl("assistant", "ja"), "/ja/contact");
  assert.equal(faqDisplayTitle({ id: 5 }), "FAQ #5");
  assert.equal(faqDisplayTitle({ id: 5, question: "  " , translations: { en: { question: "Hours?" } } }), "Hours?");
  assert.ok(FAQ_GROUPS.includes("assistant"));
});

test("automatic translation reads the Vietnamese source and fills empty locales", () => {
  const draft = emptyFaqDraft();
  draft.translations.vi = { question: "Giờ mở cửa?", answer: "8:00–17:00." };
  assert.deepEqual(faqTranslationSource(draft), { question: "Giờ mở cửa?", answer: "8:00–17:00." });
  assert.equal(faqTranslationSource(emptyFaqDraft()), null);

  const translations = Object.fromEntries(FAQ_TRANSLATE_TARGETS.map((locale) => [locale, { question: `Q ${locale}`, answer: `A ${locale}` }]));
  const result = applyTranslations(draft, translations);
  assert.equal(result.applied.length, 6);
  assert.deepEqual(result.skipped, []);
  assert.equal(result.draft.translations.ja.question, "Q ja");
  assert.equal(faqCompleteness(result.draft).missing.length, 0);
});

test("automatic translation keeps existing copy unless overwrite is explicit", () => {
  const draft = emptyFaqDraft();
  draft.translations.vi = { question: "Giờ mở cửa?", answer: "8:00–17:00." };
  draft.translations.en = { question: "Opening hours?", answer: "8:00–17:00." };
  const translations = Object.fromEntries(FAQ_TRANSLATE_TARGETS.map((locale) => [locale, { question: `Q ${locale}`, answer: `A ${locale}` }]));
  const kept = applyTranslations(draft, translations);
  assert.equal(kept.skipped.includes("en"), true);
  assert.equal(kept.draft.translations.en.question, "Opening hours?");
  const forced = applyTranslations(draft, translations, { overwrite: true });
  assert.equal(forced.draft.translations.en.question, "Q en");
});

test("automatic translation drops malformed or oversized entries", () => {
  const draft = emptyFaqDraft();
  const result = applyTranslations(draft, {
    en: { question: "Q".repeat(400), answer: "ok" },
    ru: { question: "  ", answer: "only answer" },
  });
  assert.deepEqual(result.applied, []);
  assert.equal(result.draft.translations.en.question, "");
  assert.equal(result.draft.translations.en.answer, "");
});
