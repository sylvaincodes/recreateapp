"use client"

import { useEffect, useState } from "react"
import type { AdminGeneration } from "@repo/shared"
import { api } from "@/lib/api"
import { GenerationsList } from "@/components/modules/dashboard"

export default function DashboardGenerationsPage() {
  const [generations, setGenerations] = useState<AdminGeneration[]>([])

  useEffect(() => {
    let cancelled = false

    api.generations
      .getAll()
      .then((data) => {
        if (cancelled) return
        setGenerations((data as AdminGeneration[]) ?? [])
      })
      .catch(() => {
        // Keep the empty state when the endpoint is unavailable.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return <GenerationsList generations={generations} />
}
