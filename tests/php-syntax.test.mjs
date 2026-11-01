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

test("dashboard shipment detail exposes the ViettelPost cost breakdown with a push-history backfill", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /'cost_breakdown' => \$cost_breakdown/);
  assert.match(adapter, /private static function shipment_cost_breakdown\( \$order \)/);
  assert.match(adapter, /Epic_VTP_Client::get_push_history\( \$tracking \)/);
  assert.match(adapter, /Epic_VTP_Client::parse_cost_breakdown\( \$latest \)/);
  assert.match(adapter, /'courier_base_fee' =>/);
  assert.match(adapter, /'fuel_surcharge' =>/);

  const vieRoot = new URL("../../wordpress-plugins/epic-viettelpost-shipping/", import.meta.url);
  const client = fs.readFileSync(new URL("includes/class-vtp-client.php", vieRoot), "utf8");
  assert.match(client, /public static function get_push_history\( \$order_number \)/);
  assert.match(client, /public static function parse_cost_breakdown\( array \$data \)/);
  assert.match(client, /list-data-push-his\?orderNumber=/);
  assert.match(client, /public static function get_price_detail\( \$args, \$service_code \)/);
  assert.match(client, /\/v2\/order\/getPriceNlp/);
  const webhook = fs.readFileSync(new URL("includes/class-webhook.php", vieRoot), "utf8");
  assert.match(webhook, /META_COST_BREAKDOWN/);
  assert.match(webhook, /META_TRACKING_HISTORY/);
  // The stored courier fee is the all-in total, never the main-freight component.
  assert.match(webhook, /isset\( \$data\['MONEY_TOTAL'\] \)/);
});

test("dashboard quotes a direct-order shipping fee with the fuel and VAT breakdown", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /register_rest_route\( self::NS, '\/shipping\/quote'/);
  assert.match(adapter, /public static function shipping_quote\( \$request \)/);
  assert.match(adapter, /Epic_VTP_Client::get_price_all_nlp\( \$args \)/);
  assert.match(adapter, /Epic_VTP_Client::get_price_detail\( \$args, \$service \)/);
  assert.match(adapter, /private static function shipping_quote_parcel\( array \$items \)/);
});

test("dashboard direct orders use HPOS-safe address setters and verify persistence", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /set_billing_address\( \$address \)/);
  assert.match(adapter, /set_shipping_address\( \$address \)/);
  assert.match(adapter, /private static function direct_order_is_persisted\( \$order_id \)/);
  assert.match(adapter, /direct_order_is_persisted\( \$order_id \)/);
  assert.match(adapter, /catch \( \\Throwable \$e \)/);
  assert.doesNotMatch(adapter, /set_address\( \$address, 'billing' \);\s*\$order->set_address/);
});

test("direct COD order creation stays unpaid and never calls unsupported set_paid", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.doesNotMatch(adapter, /\$order->set_paid\(\s*false\s*\)/);
  assert.match(adapter, /'on-hold'/);
});

test("direct order apply replays a matching receipt before consuming its preview token", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  const apply = adapter.slice(adapter.indexOf("public static function order_apply"), adapter.indexOf("private static function normalize_order_draft"));
  assert.ok(apply.indexOf("find_direct_order_receipt") >= 0, "apply must inspect an existing idempotency receipt");
  assert.ok(apply.indexOf("find_direct_order_receipt") < apply.indexOf("get_transient"), "receipt replay must work after the preview token was consumed");
  assert.match(apply, /idempotency_conflict/);
  assert.match(adapter, /claim_direct_order_preview/);
});

test("dashboard BFF preserves a safe WordPress error code and status", () => {
  const bff = fs.readFileSync(new URL("../../admin-dashboard/src/app/api/dashboard/[...path]/route.ts", import.meta.url), "utf8");
  assert.match(bff, /\{ error: message, \.\.\.\(code \? \{ code \} : \{\}\) \}/);
});

test("audit endpoint filters records, paginates, and returns historical filter choices", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  const audit = adapter.slice(adapter.indexOf("public static function audit( $request )"), adapter.indexOf("public static function finance_export"));
  for (const parameter of ["from", "to", "user_id", "record_id", "include_filters"]) assert.match(audit, new RegExp(`get_param\\( '${parameter}' \\)`));
  assert.match(audit, /array\( 'resource', 'action', 'outcome' \)/);
  assert.match(audit, /'total_pages'\s*=>/);
  assert.match(adapter, /user_name/);
  assert.match(audit, /ORDER BY id DESC/);
  assert.match(audit, /Asia\/Ho_Chi_Minh/);
  assert.match(audit, /prepare\(/);
  assert.match(audit, /audit_filter_options/);
});

test("dashboard direct orders persist the selected ward name into address_2", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /\$ward_name = isset\( \$customer\['ward_name'\] \)/);
  assert.match(adapter, /\$address_2 = '' !== \$ward_name \? \$ward_name : \$extra/);
  assert.match(adapter, /'ward_name' => \$ward_name/);
});

test("order detail returns the structured province/ward so the edit form can prefill", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  assert.match(adapter, /update_meta_data\( '_epic_ward_name', \$ward_name \)/);
  assert.match(adapter, /'province_id' => \(int\) \$order->get_meta\( '_epic_vtp_province_id' \)/);
  assert.match(adapter, /'ward_id' => \(int\) \$order->get_meta\( '_epic_ward_id' \)/);
  assert.match(adapter, /'ward_name' => \(string\) \$order->get_meta\( '_epic_ward_name' \)/);
});

test("dashboard shipment label action validates the print size and exposes label options", { skip: !pluginAvailable }, () => {
  const adapter = fs.readFileSync(new URL("includes/class-epic-admin-dashboard.php", pluginRoot), "utf8");
  const label = adapter.slice(adapter.indexOf("if ( 'label' === $action )"), adapter.indexOf("if ( 'status' === $action )"));
  assert.match(label, /in_array\( \$label_size, array\( '1', '2', '100' \), true \)/);
  assert.match(label, /invalid_label_size/);
  assert.match(label, /Epic_VTP_Client::print_url\( \$token, \$label_size, \$show_postage \)/);
  assert.match(adapter, /'label_options' => self::shipment_label_options\(\)/);
  assert.match(adapter, /private static function shipment_label_options\(\)/);
  assert.match(adapter, /'default_show_postage' =>/);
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
