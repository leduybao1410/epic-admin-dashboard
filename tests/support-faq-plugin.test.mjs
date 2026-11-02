import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const PhpParser = require("php-parser");
const engine = new PhpParser.Engine({ parser: { phpVersion: "7.4", suppressErrors: false }, ast: { withPositions: true } });
const pluginRoot = new URL("../../wordpress-plugins/epic-support-faq/", import.meta.url);

const files = [
  "epic-support-faq.php",
  "includes/class-store.php",
  "includes/class-rest-api.php",
];

test("support FAQ plugin parses and ships a valid seed", async () => {
  for (const file of files) {
    const source = await readFile(new URL(file, pluginRoot), "utf8");
    assert.doesNotThrow(() => engine.parseCode(source, file), `${file} must parse`);
  }
  const seed = JSON.parse(await readFile(new URL("data/seed-faqs.json", pluginRoot), "utf8"));
  assert.equal(seed.items.length, 34);
  assert.deepEqual(seed.locales, ["vi", "en", "ru", "hi", "zh", "ko", "ja"]);
  assert.deepEqual(seed.groups, ["home", "coffee", "visit", "contact", "roastery", "wholesale"]);
  for (const item of seed.items) {
    assert.match(item.key, /^[a-z]+-\d+$/);
    assert.ok(seed.groups.includes(item.group));
    assert.ok(item.translations.vi?.question && item.translations.vi?.answer);
    assert.ok(item.translations.en?.question && item.translations.en?.answer);
  }
  const complete = seed.items.filter((item) => seed.locales.every((locale) => item.translations[locale]?.question && item.translations[locale]?.answer));
  assert.equal(complete.length, 34, "every seed FAQ ships in all seven locales");
});

test("support FAQ plugin owns its schema, versioning and compile hooks", async () => {
  const store = await readFile(new URL("includes/class-store.php", pluginRoot), "utf8");
  assert.match(store, /epic_support_faqs/);
  assert.match(store, /epic_support_faq_translations/);
  assert.match(store, /epic_support_faq_bundles/);
  assert.match(store, /UNIQUE KEY seed_key/);
  assert.match(store, /PRIMARY KEY {2}\(faq_id, locale\)/);
  assert.match(store, /const LOCALES = array\( 'vi', 'en', 'ru', 'hi', 'zh', 'ko', 'ja' \)/);
  assert.match(store, /faq_incomplete_translations/);
  assert.match(store, /Translate every language before publishing/);
  assert.match(store, /substr\( hash\( 'sha256', \$locale \. '\|' \. \$json_items \), 0, 16 \)/);
  assert.match(store, /wp_json_encode\( \$items \)/);
  assert.match(store, /while \( \$items && strlen\( wp_json_encode\( \$items \) \) > \$max_bytes \)/);
  assert.match(store, /update_option\( 'epic_support_faq_last_compiled'/);
  assert.match(store, /self::write_translations\( \$id, \$translations \)/);
  assert.match(store, /read_only|sanitize_textarea_field/);
  assert.match(store, /sanitize_textarea_field/);
  assert.match(store, /X-EPIC-Faq-Key/);
  assert.match(store, /faq_translation_not_configured/);
  assert.match(store, /source = 'seed'/);
});

test("support FAQ routes stay session-gated and the bundle is secret-gated", async () => {
  const rest = await readFile(new URL("includes/class-rest-api.php", pluginRoot), "utf8");
  const entry = await readFile(new URL("epic-support-faq.php", pluginRoot), "utf8");
  const adapter = await readFile(new URL("../../wordpress-plugins/epic-admin-dashboard/includes/class-epic-admin-dashboard.php", import.meta.url), "utf8");
  assert.match(rest, /Epic_Admin_Dashboard::require_admin_session\( \$request \)/);
  assert.match(rest, /Epic_Agent_Settings::get_shared_secret\(\)/);
  assert.match(rest, /hash_equals\( \$expected, \$provided \)/);
  assert.match(rest, /'\/faqs'/);
  assert.match(rest, /'\/faqs\/\(\?P<id>\\d\+\)\/publish'/);
  assert.match(rest, /'\/faqs\/\(\?P<id>\\d\+\)\/unpublish'/);
  assert.match(rest, /'\/faqs\/bundle'/);
  assert.match(rest, /'\/faqs\/rebuild'/);
  assert.match(rest, /'\/faqs\/import'/);
  assert.match(rest, /'\/faqs\/translate'/);
  assert.match(rest, /'\/faqs\/reorder'/);
  assert.match(rest, /'\/faq-context'/);
  assert.match(rest, /'if-none-match'/);
  assert.match(rest, /set_status\( 304 \)/);
  assert.match(rest, /Cache-Control', 'private, max-age=60'/);
  assert.match(entry, /epic_support_faq_translate_url/);
  assert.match(entry, /epic_support_faq_translate_secret/);
  assert.match(entry, /rest_api_init/);
  assert.match(entry, /register_activation_hook/);
  assert.match(entry, /plugins_loaded/);
  assert.match(adapter, /public static function require_admin_session/);
});
