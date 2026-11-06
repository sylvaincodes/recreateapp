"use client"

import { ApiError, api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import type { AdminUser } from "@repo/shared"
import { AccountsTable } from "@/components/modules/admin"
import { AccessDenied } from "@/components/layout/AccessDenied"

const DEFAULT_USERS: AdminUser[] = []

type PageStatus = "loading" | "ready" | "error"

export function AccountsPageClient() {
  const router = useRouter()
  const [users, setUsers] = useState(DEFAULT_USERS)
  const [status, setStatus] = useState<PageStatus>("loading")
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    api.admin.accounts
      .getAll()
      .then((data) => {
        if (cancelled) return
        setUsers(data || DEFAULT_USERS)
        setStatus("ready")
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/admin/login")
          return
        }
        if (error instanceof ApiError && error.status === 403) {
          router.replace("/")
          return
        }
        setStatus("error")
      })

    return () => {
      cancelled = true
    }
  }, [retryKey, router])

  if (status === "loading") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Loading accounts…</p>
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load accounts
        </h1>
        <p className="mt-2 text-sm text-muted">
          Check that the API is running, then try again.
        </p>
        <button
          onClick={() => {
            setStatus("loading")
            setRetryKey((key) => key + 1)
          }}
          className="mt-5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Retry
        </button>
      </div>
    )
  }

  return <AccountsTable users={users} />
}
