import { notFound } from "next/navigation";
import { RecordsPage } from "@/components/records-page";
import { RecordsHub, SettingsPage } from "@/components/hub-pages";
import { AuditLogPage } from "@/components/audit-log";
import { modules } from "@/lib/modules";

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const definition = modules.find((item) => item.id === module);
  if (!definition || module === "overview") notFound();
  if (module === "finance" || module === "marketing") return <RecordsHub module={module} title={definition.label} />;
  if (module === "wholesale-orders") return <RecordsHub module="wholesale" title={definition.label} />;
  if (module === "settings") return <SettingsPage />;
  if (module === "audit") return <AuditLogPage />;
  return <RecordsPage module={module} title={definition.label} resource={definition.resource} />;
}
