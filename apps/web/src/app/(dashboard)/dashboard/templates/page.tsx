"use client"

import { useCallback, useEffect, useState } from "react"
import type { AdminTemplate, Category } from "@repo/shared"
import { api } from "@/lib/api"
import { TemplateGallery } from "@/components/modules/dashboard"
import { Pagination } from "@/components/ui"
import { useCursorPagination } from "@/lib/use-cursor-pagination"

export default function DashboardTemplatesPage() {
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [categories, setCategories] = useState<Category[]>([])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
    }, 300)

    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let cancelled = false

    api.templates
      .getCategories()
      .then((data) => {
        if (!cancelled) setCategories(data ?? [])
      })
      .catch(() => {
        if (!cancelled) setCategories([])
      })

    return () => {
      cancelled = true
    }
  }, [])

  const fetchPage = useCallback(
    ({ cursor, limit }: { cursor?: string; limit: number }) =>
      api.templates.getAll({
        cursor,
        limit,
        search: search || undefined,
        categoryId: categoryId || undefined,
      }),
    [categoryId, search],
  )

  const templates = useCursorPagination<AdminTemplate>({
    fetchPage,
    queryKey: `${search}|${categoryId}`,
  })

  return (
    <div className="space-y-6">
      <TemplateGallery
        templates={templates.items}
        categories={categories}
        query={query}
        onQueryChange={setQuery}
        categoryId={categoryId}
        onCategoryChange={setCategoryId}
        loading={templates.loading && templates.items.length === 0}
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
