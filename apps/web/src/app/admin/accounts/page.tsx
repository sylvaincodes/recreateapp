"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { AccountsTable } from "@/components/modules/admin"

const DEFAULT_USERS: any[] = []

export default function AdminAccountsPage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [users, setUsers] = useState(DEFAULT_USERS)

  useEffect(() => {
    api.admin.me()
      .then((profile) => {
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
          return api.admin.accounts.getAll()
        }
        router.push("/admin/login")
      })
      .then((data) => {
        setUsers(data || DEFAULT_USERS)
      })
      .catch(() => {
        router.push("/admin/login")
      })
  }, [])

  if (isAuthenticated === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base">
        <div className="text-center">
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Loading…
          </h2>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return <AccountsTable session={null} users={users} />
}
