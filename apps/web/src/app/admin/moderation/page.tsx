import { RequirePermission } from "@/components/layout/RequirePermission"
import { ModerationPageClient } from "@/components/admin/_client/ModerationPageClient"

export default function AdminModerationPage() {
  return (
    <RequirePermission pathname="/admin/moderation">
      <ModerationPageClient />
    </RequirePermission>
  )
}
