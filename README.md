# EPIC Admin Dashboard

Private Vietnamese operations dashboard for EPIC Coffee Roaster. The app is a separate Next.js deployment; WordPress remains the system of record.

## Local configuration

Copy `.env.example` to `.env.local` and set:

- `ADMIN_DASHBOARD_URL`: exact HTTPS dashboard origin.
- `WORDPRESS_URL`: WordPress admin origin.
- `EPIC_ADMIN_CLIENT_SECRET`: strong random value shared with `EPIC_ADMIN_CLIENT_SECRET` in `wp-config.php`.
- `ADMIN_AUTH_ENCRYPTION_KEY`: 32 random bytes encoded as Base64; used to seal the short-lived PKCE verifier cookie.

Set `EPIC_ADMIN_DASHBOARD_CALLBACK` in WordPress to the exact deployed dashboard `/api/auth/callback` URL. The adapter accepts an administrator-only setting under Settings → EPIC Admin Dashboard or the `EPIC_ADMIN_DASHBOARD_CALLBACK` constant. Activate `epic-admin-dashboard/epic-admin-dashboard.php` and grant access only to WordPress administrators. The plugin creates its session, one-use login grant, audit, and idempotency receipt tables on activation.

The dashboard uses the regular WordPress login and MFA. Never place WordPress credentials or the shared client secret in browser code. Use HTTPS for both hosts.

## Implemented workflows

The dashboard includes WordPress administrator sign-in and revocation, responsive Vietnamese pages, paginated records, operational metrics, order notes/status changes, shipment booking/cancellation/labels/reconciliation, reviewed product and variation edits through EPIC Product MCP, customer/order context, article edits, review moderation, lead record removal, wholesale access/pricing settings and order status changes, newsletter drafts/confirmed sends, coupon editing/redemption reporting, finance ledger views/exports, health checks, and audit records.

The plugin exposes a constrained `/wp-json/epic-admin/v1` API; it does not proxy arbitrary REST paths. See `openapi.json` for the published API description. WordPress remains the business datastore. The dashboard does not manufacture SePay payment confirmation, and uncertain courier/campaign actions require reconciliation before retry.

## Release gates and current limits

The Vercel preview used for production smoke checks is protected by Vercel Authentication. The first CLI deployment was unexpectedly classified as production, so the project currently protects all deployments; the stable alias points to the preview build. The production WordPress adapter is not yet installed because Chrome file uploads are blocked by the extension's file-URL permission. No WordPress staging target is configured in this workspace, so adapter behavior against the active plugin stack, storefront persistence, existing hooks, and external service outcomes remain unverified. Do not treat the smoke deployment as a production launch.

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
