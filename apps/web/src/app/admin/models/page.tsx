import { ModelsManager } from "@/components/modules/admin"
import { RequirePermission } from "@/components/layout/RequirePermission"

export default function AdminModelsPage() {
  return (
    <RequirePermission pathname="/admin/models">
      <ModelsManager />
    </RequirePermission>
  )
}
