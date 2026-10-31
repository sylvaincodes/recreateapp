"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { DashboardStats } from "@/components/modules/admin"

const DEFAULT_STATS: any = {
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

export default function AdminDashboardPage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [stats, setStats] = useState(DEFAULT_STATS)

  useEffect(() => {
    api.admin
      .me()
      .then((profile) => {
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
          return api.admin.stats()
        }
        router.push("/admin/login")
      })
      .then((statsData) => {
        setStats(statsData || DEFAULT_STATS)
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

  return <DashboardStats session={null} stats={stats} />
}
