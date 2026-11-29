import { ProvidersManager } from "@/components/modules/admin"
import { RequirePermission } from "@/components/layout/RequirePermission"

export default function AdminProvidersPage() {
  return (
    <RequirePermission pathname="/admin/providers">
      <ProvidersManager />
    </RequirePermission>
  )
}
