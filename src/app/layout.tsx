import type { Metadata } from "next";
import Script from "next/script";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "EPIC Admin",
  description: "Quản trị vận hành EPIC Coffee Roaster",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <html lang="vi" suppressHydrationWarning><body>{children}<Script id="epic-theme-init" nonce={nonce} strategy="beforeInteractive">{`try{var t=localStorage.getItem("epic-admin-theme");document.documentElement.dataset.theme=(t==="light"||t==="dark")?t:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch{document.documentElement.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}`}</Script></body></html>;
}
