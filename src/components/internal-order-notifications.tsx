"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { parseRecipientInput, validateInternalNotificationSettings } from "@/lib/email-operations.js";

type Settings = {
  enabled?: boolean;
  recipients?: string[];
  revision?: string;
  updated_at?: string | null;
  updated_by?: number;
  default_recipient?: string;
};

type SettingsResponse = Settings & { settings?: Settings };

export function InternalOrderNotifications() {
  const [enabled, setEnabled] = useState(false);
  const [recipientsText, setRecipientsText] = useState("");
  const [revision, setRevision] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const applyResponse = useCallback((payload: SettingsResponse) => {
    const settings = payload.settings ?? payload;
    setEnabled(settings.enabled === true);
    setRecipientsText((settings.recipients ?? []).join("\n"));
    setRevision(settings.revision ?? "");
    setUpdatedAt(settings.updated_at ?? null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/dashboard/email/order-notifications", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as SettingsResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Không tải được cấu hình thông báo đơn hàng nội bộ");
      applyResponse(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được cấu hình thông báo đơn hàng nội bộ");
    } finally {
      setLoading(false);
    }
  }, [applyResponse]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(""); setNotice("");
    try {
      const settings = validateInternalNotificationSettings({
        enabled,
        recipients: parseRecipientInput(recipientsText),
      });
      if (!revision) throw new Error("Chưa tải được phiên bản cấu hình hiện tại. Hãy tải lại trước khi lưu.");
      setBusy(true);
      const response = await fetch("/api/dashboard/email/order-notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, expected_revision: revision }),
      });
      const payload = (await response.json().catch(() => ({}))) as SettingsResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error || "Không lưu được cấu hình thông báo đơn hàng nội bộ");
      applyResponse(payload);
      setNotice(settings.enabled ? "Đã bật thông báo đơn hàng nội bộ cho danh sách người nhận." : "Đã lưu danh sách người nhận và tắt thông báo đơn hàng nội bộ.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được cấu hình thông báo đơn hàng nội bộ");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card section-card" style={{ marginTop: 16 }}>
    <div className="toolbar" style={{ padding: 0, borderBottom: 0, marginBottom: 12 }}>
      <h2 style={{ margin: 0 }}>Thông báo đơn hàng nội bộ</h2>
      <button className="quiet-button" type="button" disabled={loading || busy} onClick={() => void load()}>{loading ? "Đang tải…" : "Tải lại"}</button>
    </div>
    <p>Gửi thông báo cho từng địa chỉ nội bộ khi đơn hàng mới vào trạng thái tạm giữ/đang xử lý hoặc khi tạo đơn thủ công trong admin. Mục này tách biệt hoàn toàn với email xác nhận/giao hàng gửi cho khách. Mặc định đang tắt; Gmail bên dưới có thể sửa trước khi bật.</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {notice && <div className="success-box" role="status">{notice}</div>}
    <form onSubmit={(event) => void save(event)} style={{ display: "grid", gap: 12, maxWidth: 680 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        Bật thông báo đơn hàng nội bộ
      </label>
      <label style={{ display: "grid", gap: 5 }}>Địa chỉ nhận thông báo (mỗi dòng một email, tối đa 20)
        <textarea className="search-input" rows={4} value={recipientsText} disabled={loading} onChange={(event) => setRecipientsText(event.target.value)} placeholder="ten@mien.com" spellCheck={false} />
      </label>
      <div className="muted" style={{ fontSize: 11 }}>
        {updatedAt ? `Cập nhật lần cuối: ${updatedAt}` : "Chưa có thay đổi nào được lưu."} {revision ? `· Phiên bản ${revision.slice(0, 10)}…` : ""}
      </div>
      <div><button className="action-button" type="submit" disabled={busy || loading || !revision}>{busy ? "Đang lưu…" : "Lưu cấu hình thông báo nội bộ"}</button></div>
    </form>
  </section>;
}
