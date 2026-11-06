"use client"

import { ApiError, api } from "@/lib/api"
import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import type { AdminGeneration } from "@repo/shared"
import { GenerationsTable } from "@/components/modules/admin"
import { Pagination } from "@/components/ui"
import { useCursorPagination } from "@/lib/use-cursor-pagination"
import { AccessDenied } from "@/components/layout/AccessDenied"

type GenerationFilter = "ALL" | "COMPLETED" | "PROCESSING" | "FAILED"

export function GenerationsPageClient() {
  const router = useRouter()
  const [filter, setFilter] = useState<GenerationFilter>("ALL")

  const fetchPage = useCallback(
    ({ cursor, limit }: { cursor?: string; limit: number }) =>
      api.admin.generations.getAll({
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
    const error = generations.error
    if (!(error instanceof ApiError)) return
    if (error.status === 401) {
      router.replace("/admin/login")
    } else if (error.status === 403) {
      router.replace("/")
    }
  }, [router, generations.error])

  if (generations.loading && generations.items.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Loading generations...</p>
      </div>
    )
  }

  if (generations.error && generations.items.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load generations
        </h1>
        <p className="mt-2 text-sm text-muted">
          Check that the API is running, then try again.
        </p>
        <button
          onClick={generations.refresh}
          className="mt-5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <GenerationsTable
        session={null}
        generations={generations.items}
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
