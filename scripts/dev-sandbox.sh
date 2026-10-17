#!/usr/bin/env bash
# Local dashboard development against the Docker WordPress sandbox.
#
# The live adapter (admin.epicroastery.coffee) only accepts its own production
# HTTPS callback, so a localhost sign-in can never complete against it. This
# script points `npm run dev` at the isolated WordPress sandbox in
# ../security-sandbox instead:
#
#   1. starts the sandbox WordPress (http://localhost:8080) with WooCommerce
#      and the current epic-admin-dashboard plugin from ../wordpress-plugins
#   2. relaxes the adapter's HTTPS-only callback check *inside that container
#      only* (never committed, never deployed) so the sandbox accepts the
#      http://localhost:3000 dev callback
#   3. writes the gitignored .env.local that overrides ADMIN_DASHBOARD_URL and
#      WORDPRESS_URL while developing
#
# Idempotent; safe to re-run. Usage: scripts/dev-sandbox.sh
set -euo pipefail

DASHBOARD_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SANDBOX_DIR="${EPIC_SANDBOX_DIR:-$(cd "$DASHBOARD_DIR/.." && pwd)/security-sandbox}"
PLUGIN_SRC="$DASHBOARD_DIR/../wordpress-plugins/epic-admin-dashboard"
WP_CONTAINER="${EPIC_SANDBOX_WP_CONTAINER:-epic-sec-wp}"
WP_URL="${EPIC_SANDBOX_WP_URL:-http://localhost:8080}"
DASHBOARD_URL="${EPIC_SANDBOX_DASHBOARD_URL:-http://localhost:3000}"
ADMIN_USER="${EPIC_SANDBOX_ADMIN_USER:-admin}"
ADMIN_PASSWORD="${EPIC_SANDBOX_ADMIN_PASSWORD:-dev-only-Epic-2026!}"

[ -f "$SANDBOX_DIR/docker-compose.yml" ] || { echo "No sandbox compose file at $SANDBOX_DIR" >&2; exit 1; }
[ -f "$DASHBOARD_DIR/.env" ] || { echo "Missing $DASHBOARD_DIR/.env" >&2; exit 1; }
SECRET="$(grep -m1 '^EPIC_ADMIN_CLIENT_SECRET=' "$DASHBOARD_DIR/.env" | cut -d= -f2)"
[ -n "$SECRET" ] || { echo "EPIC_ADMIN_CLIENT_SECRET is not set in .env" >&2; exit 1; }

wp() { docker compose --profile cli run --rm wpcli "$@"; }
compose() { docker compose "$@"; }

echo "==> Starting WordPress sandbox ($WP_URL)"
cd "$SANDBOX_DIR"
compose up -d db wordpress >/dev/null
for _ in $(seq 1 60); do docker exec "$WP_CONTAINER" test -f /var/www/html/wp-includes/version.php 2>/dev/null && break; sleep 2; done
for _ in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' "$WP_URL/" || true)" != "000" ] && break; sleep 2; done

if ! wp core is-installed >/dev/null 2>&1; then
  echo "==> Installing WordPress"
  wp core install --url="$WP_URL" --title="EPIC Admin Dev" --admin_user="$ADMIN_USER" \
    --admin_password="$ADMIN_PASSWORD" --admin_email=dev@epic.local --skip-email >/dev/null
fi

echo "==> Enabling REST pretty permalinks"
wp rewrite structure '/%postname%/' --hard >/dev/null
wp rewrite flush --hard >/dev/null

echo "==> Installing WooCommerce and the current dashboard adapter"
if ! wp plugin is-installed woocommerce >/dev/null 2>&1; then wp plugin install woocommerce --activate >/dev/null; fi
wp plugin activate woocommerce >/dev/null 2>&1 || true
docker cp "$PLUGIN_SRC/." "$WP_CONTAINER:/var/www/html/wp-content/plugins/epic-admin-dashboard/" >/dev/null

# Sandbox-only deviation: the repo adapter requires an https callback. Dropping
# that clause in the container copy lets the http://localhost:3000 dev callback
# through; the repository and the deployed plugin keep the strict check.
docker exec -i "$WP_CONTAINER" php <<'PHP'
<?php
$file = "/var/www/html/wp-content/plugins/epic-admin-dashboard/includes/class-epic-admin-dashboard.php";
$source = file_get_contents($file);
$needle = " || 'https' !== wp_parse_url( \$callback, PHP_URL_SCHEME )";
if (substr_count($source, $needle) === 1) { file_put_contents($file, str_replace($needle, "", $source)); }
PHP
wp plugin activate epic-admin-dashboard >/dev/null

if ! wp user get "$ADMIN_USER" >/dev/null 2>&1; then
  echo "==> Recreating the administrator account"
  wp user create "$ADMIN_USER" dev@epic.local --role=administrator --user_pass="$ADMIN_PASSWORD" >/dev/null
fi
wp user update "$ADMIN_USER" --user_pass="$ADMIN_PASSWORD" --user_email=dev@epic.local >/dev/null

echo "==> Configuring the adapter for the dev callback"
wp config set EPIC_ADMIN_CLIENT_SECRET "$SECRET" --type=constant >/dev/null
wp config set EPIC_ADMIN_DASHBOARD_CALLBACK "$DASHBOARD_URL/api/auth/callback" --type=constant >/dev/null

cat > "$DASHBOARD_DIR/.env.local" <<EOF
# Local development only (gitignored). Points the dashboard at the Docker
# WordPress sandbox in ../../security-sandbox instead of production.
# Overrides the matching values in .env while running \`npm run dev\`.
# Regenerate with scripts/dev-sandbox.sh.
ADMIN_DASHBOARD_URL=$DASHBOARD_URL
WORDPRESS_URL=$WP_URL
EOF

cat <<EOF

Sandbox ready.
  Dashboard: $DASHBOARD_URL  (npm run dev)
  WordPress: $WP_URL/wp-admin  ($ADMIN_USER / $ADMIN_PASSWORD)
  "Tiếp tục với WordPress" now signs in through the sandbox and returns to the dashboard.
EOF
