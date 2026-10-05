import Link from "next/link";
import { requireAdmin } from "@/lib/admin-session";
import { LogoutButton } from "@/components/logout-button";
import { Navigation } from "@/components/navigation";

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireAdmin();
  return <div className="admin-shell">
    <aside className="sidebar">
      <Link href="/" className="brand" style={{ textDecoration: "none", color: "inherit" }}><span className="brand-mark">E</span><div><strong>EPIC Admin</strong><small>Trung tâm vận hành</small></div></Link>
      <div><div className="nav-label">Quản trị</div><Navigation /></div>
      <div className="side-note">Dữ liệu vận hành được quản lý tập trung trong WordPress.</div>
    </aside>
    <div className="main-area">
      <header className="topbar"><span className="crumb">EPIC Coffee Roaster / Quản trị</span><div className="user-area"><div className="user-copy"><strong>{user.name}</strong><small>Quản trị viên</small></div><span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><LogoutButton /></div></header>
      <main className="content">{children}</main>
    </div>
  </div>;
}
