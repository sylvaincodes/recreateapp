"use client"

import { api } from "@/lib/api"
import { useEffect, useState } from "react"
import { AccountsTable } from "@/components/modules/admin"

const DEFAULT_USERS: any[] = []

export default function AdminAccountsPage() {
  const [users, setUsers] = useState(DEFAULT_USERS)

  useEffect(() => {
    api.admin.accounts
      .getAll()
      .then((data) => setUsers(data || DEFAULT_USERS))
      .catch(() => {
        // Keep the empty state when the endpoint is unavailable.
      })
  }, [])

  return <AccountsTable session={null} users={users} />
}
