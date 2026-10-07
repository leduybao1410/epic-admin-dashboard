"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { DatePicker } from "@/components/date-picker";

type Filters = { from: string; to: string; user_id: string; resource: string; action: string; outcome: string; record_id: string };
type AuditItem = { id: number; user_id: number; user_name?: string; action: string; resource: string; record_id: string; outcome: string; created_at: string; fields: unknown };
type Options = { users: Array<{ id: number; name: string }>; resources: string[]; actions: string[]; outcomes: string[] };
type AuditResponse = { items?: AuditItem[]; total?: number; total_pages?: number; page?: number; per_page?: number; filters?: Options; error?: string };

const emptyFilters: Filters = { from: "", to: "", user_id: "", resource: "", action: "", outcome: "", record_id: "" };
const filterKeys = Object.keys(emptyFilters) as (keyof Filters)[];
const resourceLabels: Record<string, string> = { auth: "Xác thực", orders: "Đơn hàng", shipments: "Vận chuyển", products: "Sản phẩm", customers: "Khách hàng", content: "Nội dung", leads: "Khách tiềm năng", reviews: "Đánh giá", "wholesale-orders": "Đơn bán sỉ", "wholesale-settings": "Cài đặt bán sỉ", coupons: "Mã giảm giá", newsletter: "Tiếp thị", "newsletter-subscribers": "Người đăng ký", costs: "Chi phí", distributors: "Nhà phân phối", ledger: "Sổ tài chính" };
const outcomeLabels: Record<string, string> = { success: "Thành công", failed: "Thất bại", uncertain: "Chưa xác định" };
const actionLabels: Record<string, string> = { "auth.revoke": "Thu hồi phiên đăng nhập", "auth.revoke-all": "Thu hồi tất cả phiên", "order.create": "Tạo đơn hàng", "order.update": "Cập nhật đơn hàng", "product.preview": "Xem trước sản phẩm", "product.apply": "Cập nhật sản phẩm", "content.update": "Cập nhật nội dung", "content.trash": "Chuyển nội dung vào thùng rác", "review.approve": "Duyệt đánh giá", "review.delete": "Xóa đánh giá", "coupon.create": "Tạo mã giảm giá", "coupon.update": "Cập nhật mã giảm giá", "shipment.status": "Cập nhật vận chuyển", "shipment.reconcile": "Đối soát vận chuyển", "wholesale.settings.update": "Cập nhật cài đặt bán sỉ", "wholesale.order.update": "Cập nhật đơn bán sỉ", "newsletter.campaign.create": "Tạo chiến dịch", "newsletter.campaign.update": "Cập nhật chiến dịch", "newsletter.campaign.send": "Gửi chiến dịch" };

function readFilters(params: URLSearchParams): Filters {
  return Object.fromEntries(filterKeys.map((key) => [key, params.get(key) ?? ""])) as Filters;
}
function readPage(params: URLSearchParams) { return Math.max(1, Number(params.get("page")) || 1); }
function readPageSize(params: URLSearchParams) { const size = Number(params.get("per_page")); return [25, 50, 100].includes(size) ? size : 25; }
function writeUrl(filters: Filters, page: number, perPage: number) {
  const url = new URL(window.location.href);
  filterKeys.forEach((key) => filters[key] ? url.searchParams.set(key, filters[key]) : url.searchParams.delete(key));
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.delete("include_filters");
  return `${url.pathname}${url.search}`;
}
function fieldsFor(item: AuditItem) {
  if (Array.isArray(item.fields)) return item.fields.filter((field): field is string => typeof field === "string");
  if (typeof item.fields === "string") {
    try { const parsed: unknown = JSON.parse(item.fields); return Array.isArray(parsed) ? parsed.filter((field): field is string => typeof field === "string") : []; }
    catch { return []; }
  }
  return [];
}
function displayDate(value: string) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

export function AuditLogPage() {
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState<Filters>(() => readFilters(new URLSearchParams(searchParams.toString())));
  const [applied, setApplied] = useState<Filters>(() => readFilters(new URLSearchParams(searchParams.toString())));
  const [page, setPage] = useState(() => readPage(new URLSearchParams(searchParams.toString())));
  const [perPage, setPerPage] = useState(() => readPageSize(new URLSearchParams(searchParams.toString())));
  const [data, setData] = useState<AuditResponse | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const filtersLoaded = useRef(false);
  const filterKey = useMemo(() => JSON.stringify(applied), [applied]);

  useEffect(() => {
    function onPopState() {
      const params = new URLSearchParams(window.location.search);
      const nextFilters = readFilters(params);
      setBusy(true); setError("");
      setDraft(nextFilters); setApplied(nextFilters); setPage(readPage(params)); setPerPage(readPageSize(params));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const requestFilters = JSON.parse(filterKey) as Filters;
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    filterKeys.forEach((key) => { if (requestFilters[key]) params.set(key, requestFilters[key]); });
    if (!filtersLoaded.current) params.set("include_filters", "1");
    window.history.replaceState(null, "", writeUrl(requestFilters, page, perPage));
    fetch(`/api/dashboard/audit?${params}`, { signal: controller.signal })
      .then(async (response) => { const payload = await response.json() as AuditResponse; if (!response.ok) throw new Error(payload.error || "Không tải được nhật ký thao tác"); return payload; })
      .then((payload) => { if (controller.signal.aborted) return; setData(payload); if (payload.filters) { filtersLoaded.current = true; setOptions(payload.filters); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Không tải được nhật ký thao tác"); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [filterKey, page, perPage, refreshKey]);

  const changeDraft = (key: keyof Filters, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const applyFilters = () => { setBusy(true); setError(""); window.history.pushState(null, "", writeUrl(draft, 1, perPage)); setApplied({ ...draft }); setPage(1); setRefreshKey((value) => value + 1); };
  const clearFilters = () => { setBusy(true); setError(""); setDraft(emptyFilters); window.history.pushState(null, "", writeUrl(emptyFilters, 1, perPage)); setApplied(emptyFilters); setPage(1); setRefreshKey((value) => value + 1); };
  const changePage = (next: number) => { const bounded = Math.max(1, Math.min(data?.total_pages || 1, next)); setBusy(true); setError(""); window.history.pushState(null, "", writeUrl(applied, bounded, perPage)); setPage(bounded); };
  const changePageSize = (value: number) => { setBusy(true); setError(""); window.history.pushState(null, "", writeUrl(applied, 1, value)); setPerPage(value); setPage(1); };
  const refresh = () => { setBusy(true); setError(""); setRefreshKey((value) => value + 1); };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, data?.total_pages ?? 0);
  return <>
    <div className="page-heading audit-page-heading"><div><div className="eyebrow">EPIC / Quản lý</div><h1>Nhật ký thao tác</h1><p>Lịch sử thay đổi được ghi nhận từ dashboard. Nhật ký chỉ lưu tên trường, không lưu giá trị.</p></div><button className="quiet-button" type="button" disabled={busy} onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> Làm mới</button></div>

    <section className="card audit-filter-card" aria-label="Bộ lọc nhật ký thao tác">
      <div className="audit-filter-grid">
        <div className="audit-filter-field"><label htmlFor="audit-from">Từ ngày</label><DatePicker id="audit-from" label="Từ ngày" value={draft.from} max={draft.to || undefined} onChange={(value) => changeDraft("from", value)} /></div>
        <div className="audit-filter-field"><label htmlFor="audit-to">Đến ngày</label><DatePicker id="audit-to" label="Đến ngày" value={draft.to} min={draft.from || undefined} onChange={(value) => changeDraft("to", value)} /></div>
        <div className="audit-filter-field"><label htmlFor="audit-user">Người thao tác</label><select id="audit-user" className="search-input" value={draft.user_id} onChange={(event) => changeDraft("user_id", event.target.value)}><option value="">Tất cả người dùng</option>{options?.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></div>
        <div className="audit-filter-field"><label htmlFor="audit-resource">Nhóm dữ liệu</label><select id="audit-resource" className="search-input" value={draft.resource} onChange={(event) => changeDraft("resource", event.target.value)}><option value="">Tất cả nhóm</option>{options?.resources.map((value) => <option key={value} value={value}>{resourceLabels[value] ?? value}</option>)}</select></div>
        <div className="audit-filter-field"><label htmlFor="audit-action">Hành động</label><select id="audit-action" className="search-input" value={draft.action} onChange={(event) => changeDraft("action", event.target.value)}><option value="">Tất cả hành động</option>{options?.actions.map((value) => <option key={value} value={value}>{actionLabels[value] ?? value}</option>)}</select></div>
        <div className="audit-filter-field"><label htmlFor="audit-outcome">Kết quả</label><select id="audit-outcome" className="search-input" value={draft.outcome} onChange={(event) => changeDraft("outcome", event.target.value)}><option value="">Tất cả kết quả</option>{options?.outcomes.map((value) => <option key={value} value={value}>{outcomeLabels[value] ?? value}</option>)}</select></div>
        <div className="audit-filter-field"><label htmlFor="audit-record-id">ID bản ghi</label><input id="audit-record-id" className="search-input" value={draft.record_id} onChange={(event) => changeDraft("record_id", event.target.value)} placeholder="Nhập ID chính xác" /></div>
      </div>
      <div className="audit-filter-actions"><button className="action-button" type="button" onClick={applyFilters}>Áp dụng</button><button className="quiet-button" type="button" onClick={clearFilters}>Xóa bộ lọc</button></div>
    </section>

    {error && <div className="error-box audit-error" role="alert"><span>{error}</span><button className="quiet-button" type="button" onClick={refresh}>Thử lại</button></div>}
    <section className="card audit-results" aria-busy={busy}>
      <div className="toolbar audit-results-toolbar"><div><strong>Lịch sử</strong><span className="muted">{busy ? "Đang tải…" : `${total.toLocaleString("vi-VN")} bản ghi`}</span></div><label htmlFor="audit-page-size">Số dòng<select id="audit-page-size" className="search-input" value={perPage} onChange={(event) => changePageSize(Number(event.target.value))}><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label></div>
      <div className="table-wrap audit-table-wrap"><table className="audit-table"><thead><tr><th>Thời điểm</th><th>Người thao tác</th><th>Hành động</th><th>Nhóm dữ liệu</th><th>ID bản ghi</th><th>Trường thay đổi</th><th>Kết quả</th></tr></thead><tbody>
        {items.map((item) => <tr key={item.id}><td>{displayDate(item.created_at)}</td><td>{item.user_name || `Người dùng #${item.user_id}`}</td><td><span>{actionLabels[item.action] ?? item.action}</span><code>{item.action}</code></td><td>{resourceLabels[item.resource] ?? item.resource}</td><td>{item.record_id || "—"}</td><td>{fieldsFor(item).join(", ") || "—"}</td><td><span className="status" data-status={item.outcome === "success" ? "approved" : item.outcome === "failed" ? "failed" : "pending"}>{outcomeLabels[item.outcome] ?? item.outcome}</span></td></tr>)}
        {!busy && !error && items.length === 0 && <tr><td colSpan={7} className="empty">{total === 0 && !filterKeys.some((key) => applied[key]) ? "Chưa có thao tác được ghi nhận." : "Không tìm thấy bản ghi phù hợp."}</td></tr>}
      </tbody></table></div>
      <div className="audit-mobile-list">{items.map((item) => <article className="audit-mobile-item" key={item.id}><div className="audit-mobile-top"><strong>{actionLabels[item.action] ?? item.action}</strong><span className="status" data-status={item.outcome === "success" ? "approved" : item.outcome === "failed" ? "failed" : "pending"}>{outcomeLabels[item.outcome] ?? item.outcome}</span></div><div className="audit-mobile-meta">{displayDate(item.created_at)} · {item.user_name || `Người dùng #${item.user_id}`}</div><div>{resourceLabels[item.resource] ?? item.resource}{item.record_id && ` · #${item.record_id}`}</div><code>{item.action}</code><div className="muted">Trường: {fieldsFor(item).join(", ") || "—"}</div></article>)}{!busy && !error && items.length === 0 && <p className="empty">{total === 0 && !filterKeys.some((key) => applied[key]) ? "Chưa có thao tác được ghi nhận." : "Không tìm thấy bản ghi phù hợp."}</p>}</div>
      <div className="toolbar records-pagination audit-pagination"><span className="muted">Trang {page} / {totalPages}</span><div className="pagination-actions"><button className="quiet-button" type="button" disabled={page <= 1 || busy} onClick={() => changePage(page - 1)}>Trước</button><button className="quiet-button" type="button" disabled={page >= totalPages || busy} onClick={() => changePage(page + 1)}>Tiếp</button></div></div>
    </section>
  </>;
}
