"use client"

import { useCallback, useEffect, useState } from "react"
import type { AdminGeneration, GenerationSummary } from "@repo/shared"
import { api } from "@/lib/api"
import { GenerationsList } from "@/components/modules/dashboard"
import { Pagination } from "@/components/ui"
import { useCursorPagination } from "@/lib/use-cursor-pagination"

type GenerationFilter = "ALL" | "ACTIVE" | "COMPLETED" | "FAILED"

export default function DashboardGenerationsPage() {
  const [filter, setFilter] = useState<GenerationFilter>("ALL")
  const [summary, setSummary] = useState<GenerationSummary | null>(null)

  const fetchPage = useCallback(
    ({ cursor, limit }: { cursor?: string; limit: number }) =>
      api.generations.getAll({
        cursor,
        limit,
        status: filter === "ALL" ? undefined : filter,
      }),
    [filter],
  )

  const generations = useCursorPagination<AdminGeneration>({
    fetchPage,
    queryKey: filter,
  })

  useEffect(() => {
    let cancelled = false

    api.generations
      .getSummary()
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch(() => {
        // The list still renders without summary totals.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-6">
      <GenerationsList
        generations={generations.items}
        summary={summary}
        filter={filter}
        onFilterChange={setFilter}
      />
      <Pagination
        page={generations.page}
        hasPrevious={generations.hasPrevious}
        hasNext={generations.hasNext}
        loading={generations.loading}
        onPrevious={generations.previous}
        onNext={generations.next}
      />
    </div>
  )
}
