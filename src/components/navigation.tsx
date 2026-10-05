"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Activity, Boxes, ChevronDown, Command, Home, Menu, Package, Search, Settings2, ShoppingBag, Truck, Users, X } from "lucide-react";
import { modules } from "@/lib/modules";

const icons = { overview: Home, orders: ShoppingBag, shipments: Truck, products: Package, customers: Users, leads: Users, "wholesale-orders": Boxes, content: Package, marketing: Activity, reviews: Activity, finance: Activity, settings: Settings2 };
const groups = [
  { label: "Tổng quan", ids: ["overview"] },
  { label: "Vận hành", ids: ["orders", "shipments", "wholesale-orders"] },
  { label: "Quan hệ khách hàng", ids: ["customers", "leads", "reviews"] },
  { label: "Danh mục & tiếp thị", ids: ["products", "content", "marketing"] },
  { label: "Quản lý", ids: ["finance", "settings"] },
];

function NavLink({ item, active, compact = false, onNavigate }: { item: typeof modules[number]; active: boolean; compact?: boolean; onNavigate?: () => void }) {
  const Icon = icons[item.id];
  return <Link href={item.href} onClick={onNavigate} className={`nav-link${active ? " is-active" : ""}${compact ? " nav-link-compact" : ""}`} aria-current={active ? "page" : undefined}>
    <Icon size={18} strokeWidth={1.8} aria-hidden="true" /><span>{item.label}</span>
  </Link>;
}

export function Navigation() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const activeId = modules.find((item) => item.href === pathname || item.href !== "/" && pathname.startsWith(item.href + "/"))?.id ?? "overview";
  const matches = useMemo(() => modules.filter((item) => `${item.label} ${item.id}`.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"))), [query]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); setLauncherOpen(true);
      }
      if (event.key === "Escape") setMoreOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return <>
    <div className={`navigation-area${collapsed ? " is-collapsed" : ""}`}>
      <nav className="nav-groups" aria-label="Điều hướng chính">
        {groups.map((group) => <section className="nav-group" key={group.label}>
          <h2 className="nav-label">{group.label}</h2>
          {group.ids.map((id) => { const item = modules.find((entry) => entry.id === id)!; return <NavLink key={id} item={item} active={activeId === item.id} />; })}
        </section>)}
      </nav>
      <button className="nav-collapse" type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Mở rộng điều hướng" : "Thu gọn điều hướng"} title={collapsed ? "Mở rộng" : "Thu gọn"}><ChevronDown size={16} aria-hidden="true" /></button>
    </div>
    <nav className="mobile-tabs" aria-label="Điều hướng nhanh">
      {(["overview", "orders", "shipments"] as const).map((id) => { const item = modules.find((entry) => entry.id === id)!; return <NavLink key={id} item={item} active={activeId === id} compact />; })}
      <button className={`nav-link nav-link-compact${moreOpen ? " is-active" : ""}`} type="button" onClick={() => setMoreOpen((value) => !value)} aria-expanded={moreOpen}><Menu size={18} aria-hidden="true" /><span>Thêm</span></button>
      {moreOpen && <div className="mobile-more-panel"><button className="icon-button mobile-more-close" type="button" onClick={() => setMoreOpen(false)} aria-label="Đóng menu"><X size={18} /></button>{groups.slice(1).map((group) => <section className="nav-group" key={group.label}><h2 className="nav-label">{group.label}</h2>{group.ids.map((id) => { const item = modules.find((entry) => entry.id === id)!; return <NavLink key={id} item={item} active={activeId === id} onNavigate={() => setMoreOpen(false)} />; })}</section>)}</div>}
    </nav>
    <button className="launcher-trigger" type="button" onClick={() => setLauncherOpen(true)}><Search size={16} aria-hidden="true" /><span>Tìm khu vực…</span><kbd><Command size={11} aria-label="Command" /> K</kbd></button>
    <Dialog.Root open={launcherOpen} onOpenChange={(open) => { setLauncherOpen(open); if (open) setTimeout(() => searchRef.current?.focus(), 20); else setQuery(""); }}>
      <Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="launcher-dialog" aria-describedby={undefined}>
        <Dialog.Title className="sr-only">Đi tới khu vực</Dialog.Title>
        <div className="launcher-search"><Search size={18} aria-hidden="true" /><input ref={searchRef} aria-label="Tìm khu vực" placeholder="Tìm trang quản trị…" value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>ESC</kbd></div>
        <div className="launcher-results" role="listbox" aria-label="Khu vực quản trị">{matches.map((item) => <NavLink key={item.id} item={item} active={activeId === item.id} onNavigate={() => setLauncherOpen(false)} />)}{matches.length === 0 && <p className="empty-state">Không tìm thấy khu vực phù hợp.</p>}</div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </>;
}
