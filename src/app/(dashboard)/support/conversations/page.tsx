import { Suspense } from "react";
import { SupportConversations } from "@/components/support-conversations";

export default function SupportConversationsPage() {
  return <Suspense fallback={<div className="card empty">Hộp thư đang tải…</div>}><SupportConversations /></Suspense>;
}
