import { RequirePermission } from "@/components/layout/RequirePermission"
import { SupportPageClient } from "@/components/admin/_client/SupportPageClient"

export default function AdminSupportPage() {
  return (
    <RequirePermission pathname="/admin/support">
      <SupportPageClient />
    </RequirePermission>
  )
}
