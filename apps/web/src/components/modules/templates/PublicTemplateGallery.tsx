"use client"

import { EmptyState } from "@/components/modules/dashboard/EmptyState"
import { Pagination } from "@/components/ui/pagination"
import { api } from "@/lib/api"
import { useCursorPagination } from "@/lib/use-cursor-pagination"
import type { AdminTemplate, Category } from "@repo/shared"
import { Film, Search } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { PublicTemplateCard } from "./PublicTemplateCard"

interface PublicTemplateGalleryProps {
  initialSearch?: string
  initialCategoryId?: string
}

export function PublicTemplateGallery({
  initialSearch = "",
  initialCategoryId = "",
}: PublicTemplateGalleryProps) {
  const [query, setQuery] = useState(initialSearch)
  const [search, setSearch] = useState(initialSearch)
  const [categoryId, setCategoryId] = useState(initialCategoryId)
  const [categories, setCategories] = useState<Category[]>([])

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 300)
    return () => clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let cancelled = false
    api.templates
      .getCategories()
      .then((data) => {
        if (!cancelled) setCategories(data)
      })
      .catch(() => {
        // Categories are optional; page still works without them
      })
    return () => {
      cancelled = true
    }
  }, [])

  const fetchPage = useCallback(
    async ({ cursor, limit }: { cursor?: string; limit: number }) => {
      const page = await api.templates.getAll({
        cursor,
        limit,
        search: search || undefined,
        categoryId: categoryId || undefined,
      })
      return {
        items: page.items,
        nextCursor: page.nextCursor,
      }
    },
    [search, categoryId],
  )

  const pagination = useCursorPagination<AdminTemplate>({
    fetchPage,
    queryKey: `${search}|${categoryId}`,
  })

  const categoryOptions = [
    { id: "", name: "All" },
    ...categories.map((category) => ({ id: category.id, name: category.name })),
  ]

  if (pagination.loading) {
    return (
      <div className="space-y-8 p-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Template Library
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Find your next scene
          </h1>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-2/30 animate-pulse">
              <div className="relative h-[420px] w-full bg-surface-2 overflow-hidden">
                <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-surface-2/40 via-surface-2/20 to-surface-2/40 animate-[shimmer_2s_infinite]" />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="h-4 w-3/4 rounded-full bg-surface-2 mb-3" />
                <div className="h-3 w-1/2 rounded-full bg-surface-2 mb-2" />
                <div className="h-3 w-1/3 rounded-full bg-surface-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8 p-4 m-4">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Template Library
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Find your next scene
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Browse curated AI video templates. Each scene is ready to be recreated
          with your own assets.
        </p>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search templates…"
            className="w-full rounded-full border border-line-strong bg-surface py-2.5 pl-11 pr-4 text-sm text-foreground outline-none transition-colors placeholder:text-faint focus:border-accent/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categoryOptions.map((item) => (
            <button
              key={item.id || "all"}
              onClick={() => setCategoryId(item.id)}
              className={`rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                categoryId === item.id
                  ? "border-line-strong bg-surface-2 text-foreground"
                  : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {pagination.items.length === 0 ? (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title={
            search.trim() || categoryId
              ? "No matches"
              : "No templates yet"
          }
          description={
            search.trim() || categoryId
              ? "Try a different search term or category."
              : "Published templates will appear here once they are available."
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {pagination.items.map((template) => (
              <PublicTemplateCard key={template.id} template={template} />
            ))}
          </div>

          <Pagination
            page={pagination.page}
            hasPrevious={pagination.hasPrevious}
            hasNext={pagination.hasNext}
            loading={pagination.loading}
            onPrevious={pagination.previous}
            onNext={pagination.next}
          />
        </>
      )}
    </div>
  )
}
