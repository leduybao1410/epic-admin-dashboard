import { notFound } from "next/navigation";
import { RecordsPage } from "@/components/records-page";
import { RecordsHub, SettingsPage } from "@/components/hub-pages";
import { FaqManager } from "@/components/faq-manager";
import { EmailOperations } from "@/components/email-operations";
import { modules } from "@/lib/modules";

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const definition = modules.find((item) => item.id === module);
  if (!definition || module === "overview") notFound();
  if (module === "faqs") return <FaqManager />;
  if (module === "email") return <EmailOperations />;
  if (module === "finance" || module === "marketing") return <RecordsHub module={module} title={definition.label} />;
  if (module === "wholesale-orders") return <RecordsHub module="wholesale" title={definition.label} />;
  if (module === "settings") return <SettingsPage />;
  return <RecordsPage module={module} title={definition.label} resource={definition.resource} />;
}
