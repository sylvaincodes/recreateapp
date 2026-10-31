import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AdminTemplate } from "@repo/shared";
import { TemplateForm } from "@/components/modules/admin";

const DEFAULT_TEMPLATE: AdminTemplate = {
  id: "",
  slug: "",
  status: "DRAFT",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export default async function AdminTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  const { id } = await params;

  let template = DEFAULT_TEMPLATE;
  try {
    template = await api.admin.templates.getById(id);
  } catch {
    template = DEFAULT_TEMPLATE;
  }

  return <TemplateForm mode="edit" session={session} template={template} />;
}
