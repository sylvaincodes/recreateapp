"use client"

import { useEffect, useState } from "react"
import type {
  AdminGeneration,
  AdminTemplate,
  GenerationSummary,
} from "@repo/shared"
import { api } from "@/lib/api"
import { Overview } from "@/components/modules/dashboard"

export default function DashboardPage() {
  const [credits, setCredits] = useState(0)
  const [summary, setSummary] = useState<GenerationSummary | null>(null)
  const [generations, setGenerations] = useState<AdminGeneration[]>([])
  const [templates, setTemplates] = useState<AdminTemplate[]>([])

  useEffect(() => {
    let cancelled = false

    Promise.allSettled([
      api.credits.getBalance(),
      api.generations.getSummary(),
      api.generations.getAll({ limit: 5 }),
      api.templates.getAll({ limit: 3 }),
    ]).then(
      ([balanceResult, summaryResult, generationsResult, templatesResult]) => {
        if (cancelled) return

        if (balanceResult.status === "fulfilled") {
          setCredits(balanceResult.value?.balance ?? 0)
        }
        if (summaryResult.status === "fulfilled") {
          setSummary(summaryResult.value)
        }
        if (generationsResult.status === "fulfilled") {
          setGenerations(generationsResult.value.items ?? [])
        }
        if (templatesResult.status === "fulfilled") {
          setTemplates(templatesResult.value.items ?? [])
        }
      },
    )

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Overview
      credits={credits}
      summary={summary}
      generations={generations}
      templates={templates}
    />
  )
}
