import { RequirePermission } from "@/components/layout/RequirePermission"
import { AccountsPageClient } from "../../../components/admin/_client/AccountsPageClient"

export default function AdminAccountsPage() {
  return (
    <RequirePermission pathname="/admin/accounts">
      <AccountsPageClient />
    </RequirePermission>
  )
}
