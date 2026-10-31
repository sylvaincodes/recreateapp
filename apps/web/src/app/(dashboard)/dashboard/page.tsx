"use client"

import { useEffect, useState } from "react"
import type { AdminGeneration, AdminTemplate } from "@repo/shared"
import { api } from "@/lib/api"
import { Overview } from "@/components/modules/dashboard"

export default function DashboardPage() {
  const [credits, setCredits] = useState(0)
  const [generations, setGenerations] = useState<AdminGeneration[]>([])
  const [templates, setTemplates] = useState<AdminTemplate[]>([])

  useEffect(() => {
    let cancelled = false

    Promise.allSettled([
      api.credits.getBalance(),
      api.generations.getAll(),
      api.templates.getAll(),
    ]).then(([balanceResult, generationsResult, templatesResult]) => {
      if (cancelled) return

      if (balanceResult.status === "fulfilled") {
        setCredits(balanceResult.value?.balance ?? 0)
      }
      if (generationsResult.status === "fulfilled") {
        setGenerations((generationsResult.value as AdminGeneration[]) ?? [])
      }
      if (templatesResult.status === "fulfilled") {
        setTemplates((templatesResult.value as AdminTemplate[]) ?? [])
      }
    })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Overview
      credits={credits}
      generations={generations}
      templates={templates}
    />
  )
}
