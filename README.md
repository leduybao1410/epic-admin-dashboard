# EPIC Admin Dashboard

Private Vietnamese operations dashboard for EPIC Coffee Roaster. The app is a separate Next.js deployment; WordPress remains the system of record.

## Local configuration

Copy `.env.example` to `.env` and set:

- `ADMIN_DASHBOARD_URL`: exact HTTPS dashboard origin.
- `WORDPRESS_URL`: WordPress admin origin.
- `EPIC_ADMIN_CLIENT_SECRET`: strong random value shared with `EPIC_ADMIN_CLIENT_SECRET` in `wp-config.php`.
- `ADMIN_AUTH_ENCRYPTION_KEY`: 32 random bytes encoded as Base64; used to seal the short-lived PKCE verifier cookie.

### Local development

`scripts/dev-sandbox.sh` prepares local development against the isolated Docker WordPress sandbox in `../security-sandbox` (WordPress + WooCommerce + the current `epic-admin-dashboard` adapter) and writes the gitignored `.env.local` that overrides `ADMIN_DASHBOARD_URL=http://localhost:3000` and `WORDPRESS_URL=http://localhost:8080`. Then run `npm run dev` in this directory and sign in through **Tiếp tục với WordPress** (`admin` / `dev-only-Epic-2026!`, overridable with `EPIC_SANDBOX_ADMIN_PASSWORD`).

The sandbox plugin copy is patched in the container only, because the repository adapter requires an exact HTTPS callback and would otherwise reject `http://localhost:3000/api/auth/callback`. The repository and the deployed plugin keep the strict HTTPS check.

In development, loopback origins (`http://localhost:3000`, `http://127.0.0.1:3000`, `http://[::1]:3000`) are accepted next to `ADMIN_DASHBOARD_URL`, `/api/auth/start` uses the request origin for its redirect and WordPress callback, and the `form-action` CSP directive allows the configured `WORDPRESS_URL` origin. Production behavior is unchanged: only the configured origin is accepted.

The same `.env` also feeds the `epic-wordpress` MCP server. `~/.config/opencode/mcp/epic-wordpress-mcp.sh` sources this file, reads `EPIC_WP_MCP_URL`, `EPIC_WP_MCP_USERNAME`, and `EPIC_WP_MCP_PASSWORD` (a WordPress Application Password), and maps them to `WP_API_*` for `@automattic/mcp-wordpress-remote`. This is a separate credential from `EPIC_ADMIN_CLIENT_SECRET`: the MCP server talks to the WordPress MCP Adapter, while the client secret only bootstraps dashboard sign-in. These three are **local tooling only** — they are deliberately absent from `.env.example` and must not be added to the deployed app's environment, which would duplicate an administrator credential where nothing reads it.

Set `EPIC_ADMIN_DASHBOARD_CALLBACK` in WordPress to the exact deployed dashboard `/api/auth/callback` URL. The adapter accepts an administrator-only setting under Settings → EPIC Admin Dashboard or the `EPIC_ADMIN_DASHBOARD_CALLBACK` constant. Activate `epic-admin-dashboard/epic-admin-dashboard.php` and grant access only to WordPress administrators. The plugin creates its session, one-use login grant, audit, and idempotency receipt tables on activation.

The dashboard uses the regular WordPress login and MFA. Never place WordPress credentials or the shared client secret in browser code. Use HTTPS for both hosts.

## Production self-hosting

Production is a self-hosted Next.js process behind an HTTPS reverse proxy; there is no Vercel project or repo-level hosting config. Provide the variables from `.env.example` in the server environment (not committed), then `npm run build` and `next start` (or the standalone output). The proxy must terminate TLS, redirect HTTP to HTTPS, and overwrite the request headers Next uses:

```nginx
proxy_set_header Host $host;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Real-IP $remote_addr;   # must match EPIC_TRUST_PROXY_IP_HEADER
```

Next rebuilds `request.url` from its bind address (for example `https://0.0.0.0:3000`), so the app never derives redirects from it: `ADMIN_DASHBOARD_URL` is the authoritative origin and `EPIC_TRUST_PROXY_IP_HEADER` is the only client-address header trusted for sign-in rate limiting. Do not forward a client-supplied `X-Real-IP`.

## Implemented workflows

The dashboard includes WordPress administrator sign-in and revocation, responsive Vietnamese pages, paginated records, operational metrics, order notes/status changes, shipment booking/cancellation/labels/reconciliation, reviewed product and variation edits through EPIC Product MCP, customer/order context, article edits, review moderation, lead record removal, wholesale access/pricing settings and order status changes, newsletter drafts/confirmed sends, coupon editing/redemption reporting, finance ledger views/exports, health checks, and audit records.

The plugin exposes a constrained `/wp-json/epic-admin/v1` API; it does not proxy arbitrary REST paths. See `openapi.json` for the published API description. WordPress remains the business datastore. The dashboard does not manufacture SePay payment confirmation, and uncertain courier/campaign actions require reconciliation before retry.

## Release gates and current limits

The admin experience is a Vietnamese operations workspace built around WooCommerce and WordPress. The production EPIC Admin Dashboard adapter is installed and active, and the full administrator sign-in flow has been verified. The dashboard has a premium warm-paper/espresso interface with system, light, and dark appearance modes. The design reference is `design-system/epic-operations/MASTER.md`.

The visual redesign does not change WordPress data contracts or make the launch acceptance gate complete. No WordPress staging target is configured, so courier, email, storefront persistence, and full module acceptance still require isolated testing. Do not treat a local UI build as production acceptance.

The current interface provides linked wp-admin routes for administrator/plugin management, shipping and email settings, and wholesale invoice editing. In-dashboard content/media and translation-sibling management, lead triage beyond record removal, wholesale invoice authoring/fulfillment, broad integration-setting edits, and cost-history/distributor maintenance still need fuller workflows. Sorting/filtering coverage also varies by module. These limitations must be closed or explicitly accepted before the plan's one-launch acceptance gate.

## Run and verify

```sh
npm install
npm run dev
npm test
npm run coverage
npm run lint
npm run typecheck
npm run build
```

The coverage command measures authentication, shipment reconciliation, overview range handling, and business workflow helpers; it does not measure the whole app or PHP adapter. The PHP tests parse syntax and check selected source contracts, not WordPress runtime behavior. Run the app only against isolated staging with sandboxed courier and email integrations until all acceptance workflows pass; production launch is not ready.
