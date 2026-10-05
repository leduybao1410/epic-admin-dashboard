# EPIC Operations — UI system

The EPIC Admin is a Vietnamese operations workspace for the roastery team. It should feel considered and warm while making orders, deliveries, stock, and customer records quick to scan. Keep workflows calm, direct, and data-dense; brand character belongs in typography, surfaces, and a small amount of warm color rather than decoration.

## Brand and themes

The reference palette follows the storefront's Craft Editorial tokens.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#FAF7F2` | `#1A1512` |
| Surface | `#FFFFFF` | `#262020` |
| Raised surface | `#FFFEFA` | `#302A2A` |
| Primary text | `#1A1512` | `#FAF7F2` |
| Secondary text | `#4A423A` | `#E0D7CA` |
| Muted text | `#6F6659` | `#C0B4A6` |
| Accent | `#C2410C` | `#F6C9A4` |
| Accent surface | `#FBE9DC` | `#432F29` |
| Border | `#E8E1D5` | `#3D342C` |

Semantic states use distinct success, warning, danger, and information tokens in both themes. Primary and body text maintain at least 4.5:1 contrast; controls and state outlines maintain 3:1. Status uses an icon or label in addition to color. System appearance is the default; a person's explicit Light/Dark selection is stored locally.

## Type, rhythm, and shape

- Use locally bundled Inter with Vietnamese glyphs throughout the working interface; reserve the EPIC wordmark treatment for the brand.
- Use tabular numerals for currency, IDs, stock, and counts. Format display dates and values for Vietnamese readers and the Ho Chi Minh City business timezone.
- Spacing follows 4/8px steps, with 16/24px control and section gaps. Use 10–18px corner radii, one-pixel warm dividers, and restrained warm elevation.
- Use Lucide outline icons, 16–20px in navigation and compact controls. Icons next to text are decorative; standalone icon buttons have an accessible name.
- Motion lasts 150–200ms, preserves layout geometry, and respects reduced motion.

## Workspace patterns

- The desktop shell uses grouped navigation, a sticky top bar, a searchable keyboard launcher, and a centered work area. Navigation groups are Operations, Customers, Catalog & marketing, and Management, with Overview first.
- On phones, a four-item fixed tab bar exposes Overview, Orders, Shipping, and More. The More panel gives access to the complete navigation. Pad for the device safe area.
- Overview separates period-based sales measures from current operational queues. Make each attention item a direct, accurately labeled path into its relevant record list. Show integration warnings only when a check reports a problem.
- Record lists use a fixed resource-specific column order and supported filters only. Keep search, current filters, pagination, and selected record in the URL. Filter and page state can be restored with browser Back.
- Desktop record inspection uses a modal side panel above the existing list. Phone inspection fills the screen and provides a clear close/Back route. Keep the trigger focus on close and trap focus in the panel.
- Details are grouped by purpose: identity/status, commercial facts, related items, payments/delivery, history/notes, then actions. Keep destructive or external mutations explicit, show current status, and preserve existing preview, revision, idempotency, and confirmation contracts.
- On narrow screens, use compact record cards rather than forcing wide tables into the viewport. Only comparison tables may scroll horizontally inside their own labeled region.

## Interaction and content

- Dates use a shared ONTO-inspired calendar popover: Vietnamese captions and weekdays, Monday-first grids, warm selected-day fills, subtle today markers, previous/next controls, and Today/Clear actions. The panel fits 320px screens, supports keyboard navigation, closes with Escape and restores trigger focus. Calendar styling is scoped to protect it from record-table styles; date payloads stay ISO.

- Primary targets are at least 44×44px. Keep labels visible, use inline validation, and place async success/error feedback next to the action that caused it.
- Every interactive element supports keyboard focus and has a visible focus ring. Dialogs announce their title, contain keyboard focus, close with Escape, and return focus to the opening control.
- Keep loading, empty, partial, and failure states distinct. Never show a missing/unavailable metric as zero.
- Product editors present categories, tags, images, attributes, and locale copy as structured fields. Preserve unknown WooCommerce properties when a visible field is edited. Keep the supported locales in this order: `vi`, `en`, `ru`, `hi`, `zh`, `ko`, `ja`.
- Product changes show a readable before/after diff and warnings before Apply. Preserve the signed preview token and WooCommerce revision checks.
- Hub views, record filters, and pagination are personal navigation/display state, not saved server-side business data.

## Responsive examples

**Desktop, 1440px:** 252px grouped sidebar; sticky 68px header; 34px editorial page title; order table with six stable columns; opening an order overlays a 600px detail panel while the list stays visible.

**Tablet, 768px:** compact navigation and two-column summary cards; use a full-height record panel if a split layout cannot preserve readable content.

**Phone, 390px:** brand row and 54px top bar; single-column detail form; two-column operational cards; four fixed bottom tabs with safe-area padding; order details use a full-screen panel and no page-level horizontal overflow.

**Narrow phone, 320px:** single-column navigation More menu, readable values, and wrapped actions; cards and forms remain inside the viewport.
