"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

export default function LoginPage() {
  return <Suspense fallback={<main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Đang tải…</main>}><LoginContent /></Suspense>;
}

function LoginContent() {
  const query = useSearchParams();
  const issue = query.get("error");
  const stage = query.get("stage");
  return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
    <section className="card" style={{ width: "min(420px,100%)", padding: 30 }}>
      <div className="brand" style={{ padding: 0, marginBottom: 28 }}><span className="brand-mark">E</span><div><strong>EPIC Admin</strong><small>Trung tâm vận hành</small></div></div>
      <div className="eyebrow">Đăng nhập quản trị</div><h1 style={{ margin: "0 0 9px", fontSize: 24 }}>Chào mừng trở lại</h1>
      <p className="muted" style={{ lineHeight: 1.6, margin: "0 0 22px" }}>Đăng nhập bằng tài khoản quản trị WordPress của EPIC.</p>
      {issue && <p className="error-box" role="alert">{issue === "revocation" ? "Đã thoát trên thiết bị này, nhưng chưa thể thu hồi phiên trên máy chủ. Hãy thu hồi các phiên dashboard trong phần cài đặt WordPress." : "Phiên đăng nhập hết hạn hoặc không hợp lệ. Vui lòng thử lại."}</p>}
      {issue && stage && <p className="muted" style={{ margin: "-12px 0 18px", fontSize: 11 }}>Mã lỗi: {stage}</p>}
      <form action="/api/auth/start" method="get"><button className="action-button" type="submit" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 42, width: "100%" }}>Tiếp tục với WordPress</button></form>
      <p className="muted" style={{ marginTop: 18, fontSize: 11 }}>Chỉ tài khoản quản trị viên mới có quyền truy cập.</p>
    </section>
  </main>;
}
