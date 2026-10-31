import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { TemplateForm } from "@/components/modules/admin";

export default async function AdminNewTemplatePage() {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  return <TemplateForm mode="create" session={session} />;
}
