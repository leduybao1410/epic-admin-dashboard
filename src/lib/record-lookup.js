const ORDER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ORDER_CODE_RE = new RegExp(`^(?:EPIC-)?[${ORDER_ALPHABET}]{6}$`, "i");
const TRACKING_RE = /^[A-Za-z0-9-]{4,50}$/;

/**
 * @param {string} raw
 * @returns {{ kind: "order" | "shipment" | null, value: string }}
 */
export function detectRecordCode(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { kind: null, value: "" };
  if (/^EPIC-/i.test(value)) {
    if (ORDER_CODE_RE.test(value)) {
      const body = value.replace(/^EPIC-/i, "").toUpperCase();
      return { kind: "order", value: `EPIC-${body}` };
    }
    return { kind: null, value };
  }
  if (ORDER_CODE_RE.test(value)) {
    return { kind: "order", value: `EPIC-${value.toUpperCase()}` };
  }
  if (!value.includes(" ") && TRACKING_RE.test(value) && /\d/.test(value)) {
    return { kind: "shipment", value: value.toUpperCase() };
  }
  return { kind: null, value };
}

/**
 * @param {{ kind: "order" | "shipment" | null, value: string, id?: number }} result
 * @returns {string}
 */
export function buildLookupHref(result) {
  if (!result || !result.kind || !result.id) return "";
  const module = result.kind === "order" ? "orders" : "shipments";
  const params = new URLSearchParams({ search: result.value, record: String(result.id) });
  return `/${module}?${params.toString()}`;
}
