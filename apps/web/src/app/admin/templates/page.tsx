import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AdminTemplate } from "@repo/shared";
import { TemplatesTable } from "@/components/modules/admin";

const DEFAULT_TEMPLATES: AdminTemplate[] = [];

export default async function AdminTemplatesPage() {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  let templates = DEFAULT_TEMPLATES;
  try {
    templates = await api.admin.templates.getAll();
  } catch {
    templates = DEFAULT_TEMPLATES;
  }

  return <TemplatesTable session={session} templates={templates} />;
}
