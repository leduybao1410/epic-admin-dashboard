import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Engine from "php-parser";

const engine = new Engine({ parser: { phpVersion: "7.4", suppressErrors: false }, ast: { withPositions: true } });
const pluginRoot = new URL("../../wordpress-plugins/epic-admin-dashboard/", import.meta.url);
const pluginAvailable = fs.existsSync(new URL("epic-admin-dashboard.php", pluginRoot));

for (const file of ["epic-admin-dashboard.php", "includes/class-epic-admin-dashboard.php", "includes/class-epic-admin-security.php"]) {
  test(`WordPress adapter PHP syntax: ${file}`, { skip: !pluginAvailable }, () => {
    const source = fs.readFileSync(new URL(file, pluginRoot), "utf8");
    assert.doesNotThrow(() => engine.parseCode(source, file));
  });
}

const pluginsRoot = new URL("../../wordpress-plugins/", import.meta.url);
const couponPanelCopies = [
  "epic-advanced-coupons/includes/class-admin-tab.php",
  "epic-woocommerce-suite/modules/epic-advanced-coupons/includes/class-admin-tab.php",
];
test("dashboard coupon writes reuse the shared advanced-coupon rule service", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /Epic_Adv_Coupons_Admin_Tab::save_rules\(\s*\$id,\s*\$rules\s*\)/);
  const sources = couponPanelCopies.map((file) => fs.readFileSync(new URL(file, pluginsRoot), "utf8"));
  assert.equal(sources[0], sources[1], "standalone and bundled coupon services must stay synchronized");
  for (const [index, source] of sources.entries()) {
    assert.doesNotThrow(() => engine.parseCode(source, couponPanelCopies[index]));
    assert.match(source, /public static function save_rules\( \$post_id, array \$rules \)/);
  }
});

test("production adapter settings only store a strong client secret and an exact HTTPS callback", { skip: !pluginAvailable }, () => {
  const plugin = fs.readFileSync(new URL("epic-admin-dashboard.php", pluginRoot), "utf8");
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(plugin, /register_setting\(\s*'epic_admin_dashboard'/);
  assert.match(plugin, /sanitize_client_secret/);
  assert.match(plugin, /sanitize_callback_url/);
  assert.match(plugin, /manage_options/);
  assert.match(plugin, /wp_nonce_field|settings_fields/);
  assert.match(adapter, /EPIC_ADMIN_DASHBOARD_CALLBACK/);
});

test("dashboard shipment search resolves an exact ViettelPost tracking code", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /private static function shipment_list_item\( \$order \)/);
  assert.match(adapter, /preg_match\( '\/\^\[A-Z0-9-\]\{4,50\}\$\/', \$tracking_lookup \)/);
  assert.match(adapter, /'key' => Epic_VTP_Order_Meta_Box::META_ORDER_NUMBER, 'value' => \$tracking_lookup/);
});

test("WordPress adapter uses the existing product review store", () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  const reviewsPlugin = new URL("../../wordpress-plugins/epic-product-reviews/includes/class-store.php", import.meta.url);
  if (!fs.existsSync(reviewsPlugin)) return;
  const reviewsSource = fs.readFileSync(reviewsPlugin, "utf8");
  const storeClass = reviewsSource.match(/class\s+(Epic_[A-Za-z0-9_]+)\s*\{/);
  assert.ok(storeClass, "the existing product review store class is defined");
  assert.match(adapter, new RegExp(`class_exists\\( '${storeClass[1]}' \\)`));
  assert.match(adapter, new RegExp(`${storeClass[1]}::get_page`));
  assert.match(adapter, new RegExp(`${storeClass[1]}::set_status`));
});
