import { SettingsPage } from "@/components/modules/admin/settings"
import { RequirePermission } from "@/components/layout/RequirePermission"

export default function AdminSettingsPage() {
  return (
    <RequirePermission pathname="/admin/settings">
      <SettingsPage />
    </RequirePermission>
  )
}
