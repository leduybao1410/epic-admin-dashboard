"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  MAIL_STATUS_OPTIONS,
  MAIL_TYPE_OPTIONS,
  formatMailTimestamp,
  mailStatusLabel,
  mailTypeLabel,
  validateMailTestInput,
  validateTemplatePreviewInput,
} from "@/lib/email-operations.js";

type MailError = { id?: number; error?: string | null; created_at?: string } | null;

type MailStatus = {
  mailer?: string;
  mailer_label?: string;
  transport?: string;
  transport_detail?: { host?: string | null; port?: number | null; tls?: string | null } | null;
  sender?: string;
  from_email?: string;
  from_name?: string;
  last_error?: MailError;
  allowlist_count?: number;
  allowlist?: string[];
  rate_limit_remaining?: number;
  rate_limit_max_per_hour?: number;
  templates?: string[];
  wp_mail_smtp_active?: boolean;
};

type LogRow = {
  id: number;
  created_at: string;
  recipient: string;
  subject: string;
  template?: string | null;
  status: string;
  error?: string | null;
  order_code?: string;
  order_id?: number;
  type?: string;
};

type LogResponse = {
  items?: LogRow[];
  total?: number;
  limit?: number;
  offset?: number;
  order_notifications?: { items?: Array<{ recipient: string; status: string; error?: string | null; source?: string; attempts?: number }> };
};

type Preview = {
  template: string;
  locale: string;
  to: string;
  allowlisted: boolean;
  subject: string;
  html: string;
  text: string;
  preview_hash: string;
};

const DEFAULT_VARS = '{\n  "name": "Minh Anh",\n  "note": "Nội dung kiểm tra"\n}';

async function parseResponse(response: Response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "Thao tác email không thành công");
    Object.assign(error, { status: response.status, code: payload.code });
    throw error;
  }
  return payload;
}

export function EmailOperations() {
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [testTo, setTestTo] = useState("");
  const [testNote, setTestNote] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const testKeyRef = useRef<string>("");

  const [template, setTemplate] = useState("hospitality-hotel-intro");
  const [locale, setLocale] = useState("vi");
  const [templateTo, setTemplateTo] = useState("");
  const [subjectOverride, setSubjectOverride] = useState("");
  const [varsText, setVarsText] = useState(DEFAULT_VARS);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const templateKeyRef = useRef<string>("");

  const [orderCode, setOrderCode] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [logOffset, setLogOffset] = useState(0);
  const [log, setLog] = useState<LogResponse>({ items: [], total: 0 });
  const [logBusy, setLogBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusBusy(true);
    try {
      const response = await fetch("/api/dashboard/email/status", { cache: "no-store" });
      const payload = (await parseResponse(response)) as MailStatus;
      setStatus(payload);
      if (payload.templates?.length) {
        setTemplate((current) => (payload.templates?.includes(current) ? current : payload.templates?.[0] ?? current));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được trạng thái email");
    } finally {
      setStatusBusy(false);
    }
  }, []);

  const loadLog = useCallback(async (nextOffset: number, nextOrder: string, nextType: string, nextStatus: string) => {
    setLogBusy(true);
    try {
      const params = new URLSearchParams({ limit: "20", offset: String(nextOffset) });
      if (nextOrder.trim()) params.set("order_code", nextOrder.trim());
      if (nextType) params.set("type", nextType);
      if (nextStatus) params.set("status", nextStatus);
      const response = await fetch(`/api/dashboard/email/log?${params}`, { cache: "no-store" });
      const payload = (await parseResponse(response)) as LogResponse;
      setLog(payload);
      setLogOffset(nextOffset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được nhật ký email");
    } finally {
      setLogBusy(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStatus();
      void loadLog(0, "", "", "");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStatus, loadLog]);

  async function sendTest(event: FormEvent) {
    event.preventDefault();
    setError(""); setNotice("");
    try {
      const input = validateMailTestInput({ to: testTo, note: testNote });
      setTestBusy(true);
      if (!testKeyRef.current) testKeyRef.current = crypto.randomUUID();
      let response: Response;
      try {
        response = await fetch("/api/dashboard/email/test", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": testKeyRef.current },
          body: JSON.stringify(input),
        });
      } catch {
        throw new Error("Mất kết nối khi gửi thử. Nhấn lại để kiểm tra kết quả trước khi gửi lại.");
      }
      let payload: Record<string, unknown> = {};
      try {
        payload = await parseResponse(response);
        testKeyRef.current = "";
      } catch (inner) {
        const code = typeof inner === "object" && inner && "code" in inner ? String((inner as { code: unknown }).code) : "";
        if (code !== "mail_send_outcome_unknown" && Number((inner as { status?: number }).status) < 500) testKeyRef.current = "";
        throw inner;
      }
      setNotice(`Đã gửi thử tới ${String(payload.to ?? input.to)} (log #${String(payload.log_id ?? "")}).`);
      await Promise.all([loadStatus(), loadLog(0, orderCode, typeFilter, statusFilter)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gửi được email thử");
    } finally {
      setTestBusy(false);
    }
  }

  function clearPreview() {
    setPreview(null);
    setConfirmed(false);
    templateKeyRef.current = "";
  }

  function parseVars() {
    try {
      const parsed = JSON.parse(varsText || "{}");
      return parsed;
    } catch {
      throw new Error("Biến mẫu không phải JSON hợp lệ.");
    }
  }

  async function loadPreview(event: FormEvent) {
    event.preventDefault();
    setError(""); setNotice(""); clearPreview();
    try {
      const input = validateTemplatePreviewInput({
        template,
        locale,
        to: templateTo,
        subject_override: subjectOverride,
        vars: parseVars(),
      });
      setPreviewBusy(true);
      const response = await fetch("/api/dashboard/email/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const payload = (await parseResponse(response)) as Preview;
      setPreview(payload);
      if (!payload.allowlisted) setError("Địa chỉ nhận chưa nằm trong allowlist gửi mail; không thể gửi thật.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xem trước được mẫu email");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function sendTemplate() {
    if (!preview) return;
    setError(""); setNotice("");
    if (!confirmed) { setError("Xác nhận đã kiểm tra nội dung xem trước trước khi gửi."); return; }
    try {
      const input = validateTemplatePreviewInput({
        template,
        locale,
        to: templateTo,
        subject_override: subjectOverride,
        vars: parseVars(),
      });
      setSendBusy(true);
      if (!templateKeyRef.current) templateKeyRef.current = crypto.randomUUID();
      let response: Response;
      try {
        response = await fetch("/api/dashboard/email/send-template", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": templateKeyRef.current },
          body: JSON.stringify({
            ...input,
            preview_hash: preview.preview_hash,
            confirmed: true,
          }),
        });
      } catch {
        throw new Error("Mất kết nối khi gửi mẫu. Nhấn lại để kiểm tra kết quả trước khi gửi lại.");
      }
      let payload: Record<string, unknown> = {};
      try {
        payload = await parseResponse(response);
        templateKeyRef.current = "";
      } catch (inner) {
        const code = typeof inner === "object" && inner && "code" in inner ? String((inner as { code: unknown }).code) : "";
        if (code !== "mail_send_outcome_unknown" && Number((inner as { status?: number }).status) < 500) templateKeyRef.current = "";
        throw inner;
      }
      setNotice(`Đã gửi mẫu ${String(payload.template ?? template)} tới ${String(payload.to ?? input.to)} (log #${String(payload.log_id ?? "")}).`);
      setPreview(null); setConfirmed(false);
      await Promise.all([loadStatus(), loadLog(0, orderCode, typeFilter, statusFilter)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gửi được mẫu email");
    } finally {
      setSendBusy(false);
    }
  }

  function applyLogFilters(event: FormEvent) {
    event.preventDefault();
    setError("");
    void loadLog(0, orderCode, typeFilter, statusFilter);
  }

  const templates = status?.templates?.length ? status.templates : ["hospitality-hotel-intro", "mail-test"];
  const logItems = log.items ?? [];

  return <>
    <div className="page-heading">
      <div>
        <div className="eyebrow">EPIC / Quản trị</div>
        <h1>Email</h1>
        <p>Kiểm tra transport thật của máy chủ, gửi thử, xem trước mẫu đã duyệt rồi xác nhận gửi, và theo dõi nhật ký gửi theo mã đơn/loại/trạng thái.</p>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link className="quiet-button" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} href="/marketing?view=mail-campaigns">Chiến dịch email</Link>
        <Link className="quiet-button" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} href="/marketing?view=campaigns">Chiến dịch bản tin</Link>
        <button className="quiet-button" type="button" disabled={statusBusy} onClick={() => void loadStatus()}>{statusBusy ? "Đang tải…" : "Tải lại trạng thái"}</button>
      </div>
    </div>

    {error && <div className="error-box" role="alert">{error}</div>}
    {notice && <div className="success-box" role="status">{notice}</div>}

    <section className="card section-card">
      <h2>Trạng thái vận chuyển email</h2>
      <div className="summary-grid">
        <div>
          <div className="alert-row"><span className="muted">Transport Boot thực tế</span><strong>{status ? `${status.transport ?? status.mailer ?? "—"} · ${status.mailer_label ?? ""}` : "Đang kiểm tra…"}</strong></div>
          <div className="alert-row"><span className="muted">Người gửi</span><strong>{status?.sender || status?.from_email || "—"}{status?.from_name && !status?.sender ? ` (${status.from_name})` : ""}</strong></div>
          <div className="alert-row"><span className="muted">SMTP chi tiết</span><strong>{status?.transport_detail?.host ? `${status.transport_detail.host}:${status.transport_detail.port ?? ""} · ${status.transport_detail.tls ?? ""}` : "Không dùng SMTP"}</strong></div>
          <div className="alert-row"><span className="muted">Hạn mức giờ</span><strong>{status?.rate_limit_remaining ?? "—"} / {status?.rate_limit_max_per_hour ?? "—"}</strong></div>
        </div>
        <div>
          <div className="alert-row"><span className="muted">Allowlist người nhận</span><strong>{status?.allowlist_count ?? "—"}</strong></div>
          <div className="alert-row"><span className="muted">Địa chỉ được phép</span><strong style={{ textAlign: "right", wordBreak: "break-word" }}>{status?.allowlist?.length ? status.allowlist.join(", ") : "Chưa có hoặc không hiển thị"}</strong></div>
          <div className="alert-row"><span className="muted">Lỗi mới nhất</span><strong style={{ textAlign: "right", wordBreak: "break-word" }}>{status?.last_error?.error ? `${status.last_error.error} (${formatMailTimestamp(status.last_error.created_at)})` : "Chưa ghi nhận lỗi"}</strong></div>
        </div>
      </div>
      {status?.last_error?.error && <div className="warning-box" role="status">Lỗi gần nhất: {status.last_error.error}</div>}
    </section>

    <div className="summary-grid" style={{ marginTop: 16 }}>
      <section className="card section-card">
        <h2>Gửi email thử</h2>
        <p>Chỉ gửi tới địa chỉ nằm trong allowlist. Hệ thống dùng khóa chống gửi trùng cho mỗi lần bấm gửi.</p>
        <form onSubmit={(event) => void sendTest(event)} style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 5 }}>Email nhận
            <input className="search-input" type="email" required value={testTo} onChange={(event) => setTestTo(event.target.value)} placeholder="ten@mien.com" />
          </label>
          <label style={{ display: "grid", gap: 5 }}>Ghi chú (tối đa 200 ký tự)
            <input className="search-input" maxLength={200} value={testNote} onChange={(event) => setTestNote(event.target.value)} placeholder="Kiểm tra transport" />
          </label>
          <div><button className="action-button" type="submit" disabled={testBusy}>{testBusy ? "Đang gửi…" : "Gửi email thử"}</button></div>
        </form>
      </section>

      <section className="card section-card">
        <h2>Mẫu đã duyệt — xem trước rồi xác nhận gửi</h2>
        <p>Chỉ chọn mẫu đã đăng ký trên máy chủ. Nội dung xem trước hiển thị trong khung cách ly, không chạy script.</p>
        <form onSubmit={(event) => void loadPreview(event)} style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 5 }}>Mẫu email
            <select className="search-input" value={template} onChange={(event) => { setTemplate(event.target.value); clearPreview(); }}>
              {templates.map((slug) => <option key={slug} value={slug}>{slug}</option>)}
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ display: "grid", gap: 5 }}>Ngôn ngữ
              <select className="search-input" value={locale} onChange={(event) => { setLocale(event.target.value); clearPreview(); }}>
                <option value="vi">Tiếng Việt (vi)</option>
                <option value="en">English (en)</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 5 }}>Email nhận
              <input className="search-input" type="email" required value={templateTo} onChange={(event) => { setTemplateTo(event.target.value); clearPreview(); }} placeholder="ten@mien.com" />
            </label>
          </div>
          <label style={{ display: "grid", gap: 5 }}>Tiêu đề ghi đè (tùy chọn)
            <input className="search-input" maxLength={255} value={subjectOverride} onChange={(event) => { setSubjectOverride(event.target.value); clearPreview(); }} />
          </label>
          <label style={{ display: "grid", gap: 5 }}>Biến mẫu (JSON)
            <textarea className="search-input" rows={4} value={varsText} onChange={(event) => { setVarsText(event.target.value); clearPreview(); }} spellCheck={false} />
          </label>
          <div><button className="quiet-button" type="submit" disabled={previewBusy}>{previewBusy ? "Đang tạo xem trước…" : "Xem trước mẫu"}</button></div>
        </form>
      </section>
    </div>

    {preview && <section className="card section-card" style={{ marginTop: 16 }}>
      <h2>Xem trước: {preview.subject}</h2>
      <div className="alert-row"><span className="muted">Người nhận</span><strong>{preview.to}</strong></div>
      <div className="alert-row"><span className="muted">Nằm trong allowlist</span><span className="status" data-status={preview.allowlisted ? "approved" : "failed"}>{preview.allowlisted ? "Có" : "Không"}</span></div>
      <iframe title="Xem trước email" sandbox="" referrerPolicy="no-referrer" srcDoc={preview.html} style={{ width: "100%", minHeight: 460, marginTop: 12, border: "1px solid var(--line)", borderRadius: 10, background: "#fff" }} />
      <details style={{ marginTop: 10 }}><summary>Nội dung văn bản</summary><pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{preview.text}</pre></details>
      <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14 }}>
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        Tôi đã kiểm tra nội dung xem trước và xác nhận gửi mẫu này.
      </label>
      <div style={{ marginTop: 12 }}>
        <button className="action-button" type="button" disabled={!confirmed || sendBusy} onClick={() => void sendTemplate()}>{sendBusy ? "Đang gửi…" : "Gửi mẫu đã xác nhận"}</button>
      </div>
    </section>}

    <section className="card" style={{ marginTop: 16 }}>
      <div className="toolbar"><strong>Nhật ký gửi email</strong><span className="muted">Lọc theo mã đơn, loại và trạng thái</span></div>
      <form className="toolbar finance-filters" onSubmit={applyLogFilters}>
        <input className="search-input" value={orderCode} onChange={(event) => setOrderCode(event.target.value)} placeholder="Mã đơn (EPIC-XXXXXX) hoặc ID" aria-label="Mã đơn hàng" />
        <select className="search-input" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Loại email">
          {MAIL_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select className="search-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Trạng thái gửi">
          {MAIL_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <button className="action-button" type="submit" disabled={logBusy}>{logBusy ? "Đang lọc…" : "Lọc nhật ký"}</button>
      </form>
      {log.order_notifications?.items?.length ? <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)" }}>
        <strong>Kết quả thông báo nội bộ cho đơn:</strong>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {log.order_notifications.items.map((item) => <span key={item.recipient} className="status" data-status={item.status === "sent" ? "sent" : item.status === "failed" ? "failed" : "pending"}>{item.recipient}: {item.status}{item.error ? ` — ${item.error}` : ""}</span>)}
        </div>
      </div> : null}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Thời điểm</th><th>Loại</th><th>Mã đơn</th><th>Người nhận</th><th>Tiêu đề</th><th>Trạng thái</th><th>Lỗi</th></tr></thead>
          <tbody>
            {logItems.map((item) => <tr key={item.id}>
              <td>{formatMailTimestamp(item.created_at)}</td>
              <td>{mailTypeLabel(item.type ?? "")}</td>
              <td>{item.order_code || "—"}</td>
              <td>{item.recipient}</td>
              <td>{item.subject}</td>
              <td><span className="status" data-status={item.status === "sent" ? "sent" : "failed"}>{mailStatusLabel(item.status)}</span></td>
              <td>{item.error || "—"}</td>
            </tr>)}
            {!logItems.length && <tr><td colSpan={7} className="empty">{logBusy ? "Đang tải…" : "Chưa có bản ghi gửi email."}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="toolbar" style={{ borderTop: "1px solid var(--line)", borderBottom: 0 }}>
        <span className="muted">{log.total ? `Hiển thị ${logOffset + 1}–${Math.min(logOffset + logItems.length, log.total)} / ${log.total}` : "0 bản ghi"}</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="quiet-button" type="button" disabled={logBusy || logOffset === 0} onClick={() => void loadLog(Math.max(0, logOffset - 20), orderCode, typeFilter, statusFilter)}>Trang trước</button>
          <button className="quiet-button" type="button" disabled={logBusy || logOffset + 20 >= (log.total ?? 0)} onClick={() => void loadLog(logOffset + 20, orderCode, typeFilter, statusFilter)}>Trang sau</button>
        </div>
      </div>
    </section>
  </>;
}
