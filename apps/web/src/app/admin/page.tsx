import { RequirePermission } from "@/components/layout/RequirePermission"
import { DashboardPageClient } from "@/components/admin/_client/DashboardPageClient"

export default function AdminDashboardPage() {
  return (
    <RequirePermission pathname="/admin">
      <DashboardPageClient />
    </RequirePermission>
  )
}
