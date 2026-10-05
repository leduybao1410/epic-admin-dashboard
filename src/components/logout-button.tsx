"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();
  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    router.replace(response.ok ? "/login" : "/login?error=revocation");
    router.refresh();
  }
  return <button className="logout" type="button" onClick={logout} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={17} aria-hidden="true" /></button>;
}
