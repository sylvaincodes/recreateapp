"use client"

import { ApiError, api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import type { AdminStats } from "@repo/shared"
import { DashboardStats } from "@/components/modules/admin"
import { AccessDenied } from "@/components/layout/AccessDenied"

const DEFAULT_STATS: AdminStats = {
  users: 0,
  templates: 0,
  publishedTemplates: 0,
  draftTemplates: 0,
  generations: 0,
  completedGenerations: 0,
  failedGenerations: 0,
  activeGenerations: 0,
  recentGenerations: [],
  recentTemplates: [],
}

type PageStatus = "loading" | "ready" | "error"

export function DashboardPageClient() {
  const router = useRouter()
  const [stats, setStats] = useState(DEFAULT_STATS)
  const [status, setStatus] = useState<PageStatus>("loading")
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    api.admin
      .stats()
      .then((data) => {
        if (cancelled) return
        setStats(data || DEFAULT_STATS)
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
        <p className="font-display text-sm text-muted">Loading dashboard…</p>
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load dashboard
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

  return <DashboardStats session={null} stats={stats} />
}
