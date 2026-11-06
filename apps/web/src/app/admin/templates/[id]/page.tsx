import { RequirePermission } from "@/components/layout/RequirePermission"
import { TemplateDetailPageClient } from "@/components/admin/_client/TemplateDetailPageClient"

export default function AdminTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <RequirePermission pathname="/admin/templates/[id]/edit">
      <TemplateDetailPageClient params={params} />
    </RequirePermission>
  )
}
