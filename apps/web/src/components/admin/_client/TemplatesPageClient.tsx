"use client"

import { ApiError, api } from "@/lib/api"
import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import type { AdminTemplate, TemplateStatus } from "@repo/shared"
import { TemplatesTable } from "@/components/modules/admin"
import { Pagination } from "@/components/ui"
import { useCursorPagination } from "@/lib/use-cursor-pagination"
import { AccessDenied } from "@/components/layout/AccessDenied"

type TemplateFilter = "ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED"
type TemplateCounts = Partial<Record<TemplateStatus, number>>

export function TemplatesPageClient() {
  const router = useRouter()
  const [filter, setFilter] = useState<TemplateFilter>("ALL")

  const fetchPage = useCallback(
    async ({ cursor, limit }: { cursor?: string; limit: number }) => {
      const page = await api.admin.templates.getAll({
        cursor,
        limit,
        status: filter === "ALL" ? undefined : filter,
      })

      return {
        items: page.items,
        nextCursor: page.nextCursor,
        meta: { counts: page.counts },
      }
    },
    [filter],
  )

  const templates = useCursorPagination<
    AdminTemplate,
    { counts: TemplateCounts }
  >({
    fetchPage,
    queryKey: filter,
  })

  useEffect(() => {
    const error = templates.error
    if (!(error instanceof ApiError)) return
    if (error.status === 401) {
      router.replace("/admin/login")
    } else if (error.status === 403) {
      router.replace("/")
    }
  }, [router, templates.error])

  if (templates.loading && templates.items.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Loading templates...</p>
      </div>
    )
  }

  if (templates.error && templates.items.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load templates
        </h1>
        <p className="mt-2 text-sm text-muted">
          Check that the API is running, then try again.
        </p>
        <button
          onClick={templates.refresh}
          className="mt-5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <TemplatesTable
        session={null}
        templates={templates.items}
        filter={filter}
        onFilterChange={setFilter}
        counts={templates.meta?.counts}
        onChanged={templates.refresh}
        onRefresh={templates.refresh}
      />
      <Pagination
        page={templates.page}
        hasPrevious={templates.hasPrevious}
        hasNext={templates.hasNext}
        loading={templates.loading}
        onPrevious={templates.previous}
        onNext={templates.next}
      />
    </div>
  )
}
