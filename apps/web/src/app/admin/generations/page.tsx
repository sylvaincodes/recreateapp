import { RequirePermission } from "@/components/layout/RequirePermission"
import { GenerationsPageClient } from "@/components/admin/_client/GenerationsPageClient"

export default function AdminGenerationsPage() {
  return (
    <RequirePermission pathname="/admin/generations">
      <GenerationsPageClient />
    </RequirePermission>
  )
}
