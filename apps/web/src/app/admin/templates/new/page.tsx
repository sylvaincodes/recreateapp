import { RequirePermission } from "@/components/layout/RequirePermission"
import { NewTemplatePageClient } from "@/components/admin/_client/NewTemplatePageClient"

export default function AdminNewTemplatePage() {
  return (
    <RequirePermission pathname="/admin/templates/new">
      <NewTemplatePageClient />
    </RequirePermission>
  )
}
