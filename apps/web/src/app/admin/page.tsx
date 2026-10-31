"use client"

import { api } from "@/lib/api"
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
  const [stats, setStats] = useState(DEFAULT_STATS)

  useEffect(() => {
    api.admin
      .stats()
      .then((statsData) => setStats(statsData || DEFAULT_STATS))
      .catch(() => {
        // Keep the default stats when the endpoint is unavailable.
      })
  }, [])

  return <DashboardStats session={null} stats={stats} />
}
