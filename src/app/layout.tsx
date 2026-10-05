import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EPIC Admin",
  description: "Quản trị vận hành EPIC Coffee Roaster",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
