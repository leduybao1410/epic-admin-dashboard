# EPIC automated SEO pipeline — implementation slice (2026-12-20)

## What is implemented

### 1. Rust MCP journal contract + durable publication receipts (`wordpress-rust`)

- New crate `crates/epic-seo` with domain contract and admin monitoring state.
- 5 new tables (described in `crates/epic-core/src/schema.rs`; `ensure_epic_schema` now 82 tables):
  `epic_seo_controls`, `epic_seo_candidates`, `epic_seo_claims`, `epic_seo_drafts`,
  `epic_seo_publication_receipts`.
- 9 Rust MCP abilities under `epic-seo/*`:
  - `inventory-journal` — paginated WordPress journal inventory across statuses, public storefront
    destinations (`/{locale}/news/{base_slug}`), WordPress suffixes (`{base}-{locale}`) and intent keys.
  - `claim` — durable claim with lease/replay, missing-evidence, revoked/unverified source, duplicate
    intent/destination and active candidate/claim conflict guards; supports `create` and `refresh`.
  - `freeze-brief` — versioned, source-backed brief hash; requires verified facts with public source
    URLs and explicitly approved photo assets; brief changes after validation hold the candidate.
  - `save-draft` — one of the 7 locales (`vi` master, `en/ru/hi/zh/ko/ja` WordPress `-locale`
    suffixes); creates/updates draft posts, validates expected revision/brief hash and holds
    candidates on edits after validation.
  - `validate-drafts` — requires all 7 locales, marks content hashes validated, allows at most one
    explicit quality correction pass.
  - `publish` — publish credential only; requires all 7 validated and unchanged drafts, detects
    changed WordPress post versions/baseline drift, atomically updates 7 posts + metadata + receipt
    + candidate/claim in one DB transaction, replays stored receipts and reconciles interrupted
    pending receipts.
  - `reread-journal` — read back a live post by `post_id`/`slug` with content hash, locale,
    destination, featured image and SEO meta.
  - `reconcile-publication` — rereads all 7 posts; completes published receipts, marks partial
    publishes uncertain/held, and makes not-published interrupted sets retryable.
  - `get-state` — admin monitoring state (controls, credential readiness booleans only, schedule,
    candidates/evidence/blockers, receipts, global blockers; keys never returned).
- Draft vs publish capabilities are separate credentials (`EPIC_SEO_DRAFT_KEY` /
  `epic_seo_draft_key`, `EPIC_SEO_PUBLISH_KEY` / `epic_seo_publish_key`); missing key returns 503,
  wrong/missing credential returns 403; keys never appear in state responses.
- Epic Admin routes:
  - `GET /wp-json/epic-admin/v1/seo/state` (admin session gated)
  - `POST /wp-json/epic-admin/v1/seo/controls` (pause/hold with reason, admin session gated)
- Tests: `cargo test -p epic-seo --test seo_pipeline` (11 tests), `cargo test -p epic-mcp --test
  seo_abilities`, `cargo test -p epic-admin --test seo_admin`, foundation table count test.

### 2. Admin monitoring (`admin-dashboard`)

- Marketing hub adds **SEO** tab (`/marketing?view=seo`) rendering `SeoPipeline`.
- Shows controls (pause/hold with required reason), credential readiness, Vietnam schedule,
  blockers, candidate evidence/source links, 7-locale validation status and durable receipts.
- BFF allowlist adds only `seo/state` (GET) and `seo/controls` (POST); same-origin/auth/no-store
  preserved. `openapi.json` updated.
- Pure helpers `src/lib/seo-pipeline.js` covered by `tests/seo-pipeline.test.mjs`; coverage gate
  includes it (100% statements/lines/functions).

### 3. Versioned n8n workflows + storefront URL contract (`Product/website`)

- `integrations/n8n/seo/v1/` contains deterministic generator, inline Code-node sources, two
  generated workflow JSONs (`active: false`, placeholder credentials, MCP-only journal calls):
  - Tuesday `0 9 * * 2` Asia/Ho_Chi_Minh: get-state blockers → paginated inventory → complete
    28-day Search Console window validation → prefer refresh / one new topic with rolling 7-day
    2-set cap → claim → freeze brief → separate VI generation/evaluation → translate/adapt six →
    separate locale evaluation → 7-locale source/asset/slug validation → save drafts via MCP →
    validate draft set via MCP.
  - Thursday: `0 9 * * 4` autopublish exact eligible Tuesday 7-draft set within 72h via MCP
    publish/reconcile/reread; `15 9 * * 4` public verify; `30 10 * * 4` +90m propagation recheck;
    daily `0 9 * * *` 28/56-day review observer. HTML/canonical/content, sitemap and index are
    reported separately; index is always `unknown` with a 90-minute non-actionable grace period.
- Both legacy EPIC n8n jobs (`9PINB9jyIt58j9Wo`, `vC843aMTrDah4cSn`) are marked archived in
  `integrations/n8n/README.md`; no new workflow was imported or activated.
- `src/lib/journal-urls.ts` centralizes locale-invariant base-slug storefront paths and WordPress
  locale suffixes; `src/app/sitemap.ts` uses it. Tests: `seo-n8n-workflows.test.ts`,
  `journal-urls.test.ts`.

## Test evidence (offline/isolated; no live service calls)

- `cd wordpress-rust && cargo test -p epic-core --test foundation -p epic-seo --test seo_pipeline -p epic-mcp --test seo_abilities -p epic-admin --test seo_admin` — passed (11+1+2+foundation 11).
- `cd wordpress-rust && cargo test -p epic-mcp --test mcp_and_cron` — 6 passed.
- `cd admin-dashboard && npm test` — 199 passed; `npm run lint`, `npm run typecheck`, `npm run build` passed; `npm run coverage` passed (seo-pipeline 100% lines/functions).
- `cd Product/website && npx vitest run` — 42 files / 273 tests passed; `npx tsc --noEmit` passed.

## Remaining work / activation blockers

- Deploy the Rust backend changes (`epic-seo` crate, schema tables, MCP abilities, Epic Admin SEO
  routes) and configure distinct `EPIC_SEO_DRAFT_KEY` / `EPIC_SEO_PUBLISH_KEY` values on staging
  first. Until deployed, the live adapter has no `epic-seo/*` abilities and the admin SEO tab will
  show credential/route blockers.
- Import the two new n8n workflow JSONs **inactive** in staging, assign the Rust MCP HTTP Basic
  Auth credential, read-only Search Console OAuth credential, AI provider credential and the two
  distinct SEO credential env values; run the manual validation cases; only then activate schedules
  after approval. No live import or status changes were made here.
- n8n read-only discovery showed legacy IDs `9PINB9jyIt58j9Wo`/`vC843aMTrDah4cSn` are no longer
  accessible (archived/removed). It also showed a separate active workflow
  `EPIC SEO Posts - Keyword Store + News + Products + Buy CTA` (`yqqK1U8yeEGxEnVh`); it was left
  untouched in this pass and should be reviewed/archived by an operator before scheduling the new
  v1 workflows, to avoid duplicate content writers.
- Real n8n staging execution of workflow expressions (`$env`, HTTP MCP credential, Search Console/AI
  nodes) and live public-page verification/URL Inspection integration remain to be verified in
  staging; only deterministic offline contract tests were run.
- Deployed authenticated browser verification of Marketing → SEO against the new Rust admin route
  remains to be run after backend deployment.
