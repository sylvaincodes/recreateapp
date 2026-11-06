import { RequirePermission } from "@/components/layout/RequirePermission"
import { TemplatesPageClient } from "@/components/admin/_client/TemplatesPageClient"

export default function AdminTemplatesPage() {
  return (
    <RequirePermission pathname="/admin/templates">
      <TemplatesPageClient />
    </RequirePermission>
  )
}
