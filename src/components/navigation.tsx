"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { modules } from "@/lib/modules";

export function Navigation() {
  const pathname = usePathname();
  return <nav className="nav-list" aria-label="Điều hướng chính">
    {modules.map((item) => <Link key={item.id} href={item.href} className="nav-link" aria-current={pathname === item.href || pathname === `/${item.id}` ? "page" : undefined}><span className="nav-dot" aria-hidden="true" />{item.label}</Link>)}
  </nav>;
}
