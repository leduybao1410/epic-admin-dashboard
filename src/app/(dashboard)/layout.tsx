import Link from "next/link";
import { requireAdmin } from "@/lib/admin-session";
import { LogoutButton } from "@/components/logout-button";
import { Navigation } from "@/components/navigation";
import { ThemeControl } from "@/components/theme-control";
import { Search } from "lucide-react";

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireAdmin();
  return <div className="admin-shell">
    <aside className="sidebar">
      <Link href="/" className="brand" style={{ textDecoration: "none", color: "inherit" }}><span className="brand-mark">E</span><div><strong>EPIC</strong><small>TRUNG TÂM VẬN HÀNH</small></div></Link>
      <Navigation />
      <div className="side-note"><span className="connection-dot" />Dữ liệu được đồng bộ với WordPress</div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="topbar-context"><span className="crumb">EPIC Coffee Roaster <span aria-hidden="true">/</span> <strong>Quản trị</strong></span><span className="topbar-search-hint"><Search size={14} /> Tìm nhanh <kbd>⌘ K</kbd></span></div><div className="user-area"><ThemeControl /><span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span><div className="user-copy"><strong>{user.name}</strong><small>Quản trị viên</small></div><LogoutButton /></div></header>
      <main className="content">{children}</main>
    </div>
  </div>;
}
