"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { localToday, normalizeOverviewRange } from "@/lib/overview-query.js";

type Summary = {
  from: string; to: string; orders: number | null; revenue: number | null;
  fulfillment_backlog: number | null; low_stock: number | null;
  pending_leads: number | null; pending_reviews: number | null; currency: string | null;
};

export function Overview() {
  const searchParams = useSearchParams();
  const today = localToday();
  const [from, setFrom] = useState(searchParams.get("from") ?? today);
  const [to, setTo] = useState(searchParams.get("to") ?? today);
  const [appliedRange, setAppliedRange] = useState({ from: searchParams.get("from") ?? today, to: searchParams.get("to") ?? today });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [health, setHealth] = useState<{ woocommerce?: boolean; plugins?: Record<string, boolean> } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  const load = useCallback(async (rangeFrom: string, rangeTo: string) => {
    setBusy(true); setError("");
    try {
      const range = normalizeOverviewRange({ from: rangeFrom, to: rangeTo });
      const query = new URLSearchParams(range);
      window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
      const [statsResponse, healthResponse] = await Promise.all([
        fetch(`/api/dashboard/overview?${query}`), fetch("/api/dashboard/health"),
      ]);
      const [stats, integrations] = await Promise.all([statsResponse.json(), healthResponse.json()]);
      if (!statsResponse.ok || !healthResponse.ok || stats.error || integrations.error) throw new Error(stats.error || integrations.error || "Không tải được dữ liệu");
      setSummary(stats); setHealth(integrations);
    } catch (e) { setError(e instanceof Error ? e.message : "Không tải được dữ liệu"); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void load(appliedRange.from, appliedRange.to); }, 0); return () => window.clearTimeout(timer); }, [load, appliedRange]);

  function applyRange(event: FormEvent) {
    event.preventDefault(); setError("");
    try { setAppliedRange(normalizeOverviewRange({ from, to })); }
    catch (e) { setError(e instanceof Error ? e.message : "Khoảng thời gian không hợp lệ"); }
  }

  return <>
    <div className="page-heading"><div><div className="eyebrow">Vận hành hôm nay</div><h1>Tổng quan</h1><p>Theo dõi doanh thu, đơn cần xử lý và các cảnh báo vận hành.</p></div><span className="muted">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date())}</span></div>
    <form className="card toolbar" onSubmit={applyRange} aria-label="Lọc khoảng thời gian" style={{ justifyContent: "flex-start", gap: 10 }}>
      <label htmlFor="overview-from">Từ ngày</label><input id="overview-from" className="search-input" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
      <label htmlFor="overview-to">Đến ngày</label><input id="overview-to" className="search-input" type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
      <button className="quiet-button" type="submit" disabled={busy}>Cập nhật</button>
      {busy && <span className="muted" role="status">Đang tải số liệu…</span>}
    </form>
    {error && <div className="error-box" role="alert">{error}</div>}
    <section className="stat-grid" aria-label="Chỉ số chính">
      <Stat label="Doanh thu bán lẻ" value={money(summary?.revenue, summary?.currency)} hint="Đơn đã thanh toán, đã hoàn tất hoặc đang xử lý" />
      <Stat label="Đơn trong kỳ" value={count(summary?.orders)} hint="Mọi trạng thái trong khoảng đã chọn" />
      <Stat label="Đơn chờ thực hiện" value={count(summary?.fulfillment_backlog)} hint="Đang xử lý hoặc tạm giữ" href="/orders?status=processing" />
      <Stat label="Sản phẩm sắp hết" value={count(summary?.low_stock)} hint="Theo ngưỡng tồn kho WooCommerce" href="/products?stock=low" />
      <Stat label="Khách tiềm năng chờ xử lý" value={count(summary?.pending_leads)} hint="Email tiếp nhận còn chờ gửi" href="/leads?status=pending" />
      <Stat label="Đánh giá chờ duyệt" value={count(summary?.pending_reviews)} hint="Hàng chờ kiểm duyệt" href="/reviews?status=pending" />
    </section>
    <section className="summary-grid">
      <div className="card section-card"><h2>Công việc nhanh</h2>
        <QuickLink href="/orders" title="Kiểm tra đơn hàng mới" detail="Đối soát thanh toán và giao hàng" />
        <QuickLink href="/shipments" title="Chuẩn bị vận chuyển" detail="Rà soát đơn trước khi tạo vận đơn ViettelPost" />
        <QuickLink href="/leads" title="Theo dõi khách tiềm năng" detail="Yêu cầu liên hệ, dùng thử và bán sỉ" />
        <QuickLink href="/reviews" title="Kiểm duyệt đánh giá" detail="Xem nội dung và sản phẩm liên quan" />
      </div>
      <div className="card section-card"><h2>Kết nối hệ thống</h2>
        <Health label="WordPress" value={true} />
        <Health label="WooCommerce" value={health?.woocommerce} />
        {health?.plugins && Object.entries(health.plugins).map(([key, value]) => <Health key={key} label={key.replace(/^epic-/, "").replaceAll("-", " ")} value={value} />)}
        {!health && <p>Đang kiểm tra kết nối…</p>}
      </div>
    </section>
    <p className="muted" style={{ fontSize: 11, marginTop: 15 }}>Số liệu không khả dụng hiển thị “—”; doanh thu chỉ cộng đơn bán lẻ đã thanh toán.</p>
  </>;
}

function count(value: number | null | undefined) { return value == null ? "—" : value.toLocaleString("vi-VN"); }
function money(value: number | null | undefined, currency: string | null | undefined) { return value == null || !currency ? "—" : new Intl.NumberFormat("vi-VN", { style: "currency", currency }).format(value); }
function Stat({ label, value, hint, href }: { label: string; value: string; hint: string; href?: string }) {
  const content = <><span>{label}</span><strong>{value}</strong><small>{hint}</small></>;
  return <div className="card stat-card">{href ? <Link href={href} style={{ display: "grid", gap: 8, height: "100%", textDecoration: "none", color: "inherit" }}>{content}</Link> : content}</div>;
}
function QuickLink({ href, title, detail }: { href: string; title: string; detail: string }) { return <Link href={href} className="alert-row" style={{ textDecoration: "none", color: "inherit" }}><span><strong>{title}</strong><small style={{ display: "block", color: "var(--muted)", marginTop: 4 }}>{detail}</small></span><span aria-hidden="true">→</span></Link>; }
function Health({ label, value }: { label: string; value: boolean | undefined }) { return <div className="alert-row"><span>{label}</span><span className="status" data-status={value ? "approved" : value === undefined ? "pending" : "failed"}>{value === undefined ? "Chưa kiểm tra" : value ? "Đang hoạt động" : "Chưa khả dụng"}</span></div>; }
