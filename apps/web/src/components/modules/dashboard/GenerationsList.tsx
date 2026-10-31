"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import type { AdminGeneration } from "@repo/shared"
import { Clapperboard, Download, Film } from "lucide-react"
import { EmptyState } from "./EmptyState"
import { GenerationStatusBadge } from "./StatusBadge"
import { formatDate, isActiveGeneration } from "./utils"

type Filter = "ALL" | "ACTIVE" | "COMPLETED" | "FAILED"

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "ACTIVE", label: "In progress" },
  { key: "COMPLETED", label: "Completed" },
  { key: "FAILED", label: "Failed" },
]

function matchesFilter(generation: AdminGeneration, filter: Filter) {
  const status = generation.status?.toUpperCase()
  if (filter === "ACTIVE") return isActiveGeneration(status)
  if (filter === "COMPLETED") return status === "COMPLETED"
  if (filter === "FAILED") return status === "FAILED" || status === "CANCELLED"
  return true
}

export function GenerationsList({
  generations,
}: {
  generations: AdminGeneration[]
}) {
  const [filter, setFilter] = useState<Filter>("ALL")

  const sorted = useMemo(
    () =>
      [...generations].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [generations],
  )

  const filtered = useMemo(
    () => sorted.filter((generation) => matchesFilter(generation, filter)),
    [filter, sorted],
  )

  const completed = sorted.filter(
    (generation) => generation.status?.toUpperCase() === "COMPLETED",
  ).length
  const creditsUsed = sorted.reduce(
    (total, generation) => total + (generation.creditsSpent || 0),
    0,
  )

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Library
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            My Videos
          </h1>
          <p className="mt-2 text-sm text-muted">
            Every render you have created, with its status and credit usage.
          </p>
        </div>

        <Link
          href="/dashboard/templates"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          <Film className="h-4 w-4" />
          New video
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
            Total
          </p>
          <p className="mt-1 font-display text-xl font-semibold text-foreground">
            {sorted.length}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
            Completed
          </p>
          <p className="mt-1 font-display text-xl font-semibold text-foreground">
            {completed}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
            Credits used
          </p>
          <p className="mt-1 font-display text-xl font-semibold text-foreground">
            {creditsUsed}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-line pb-4">
        {FILTERS.map((item) => {
          const count = sorted.filter((generation) =>
            matchesFilter(generation, item.key),
          ).length

          return (
            <button
              key={item.key}
              onClick={() => setFilter(item.key)}
              className={`rounded-full px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                filter === item.key
                  ? "border border-line-strong bg-surface-2 text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {item.label} ({count})
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Clapperboard className="h-5 w-5" />}
          title={
            sorted.length === 0
              ? "No videos yet"
              : `No ${FILTERS.find((item) => item.key === filter)?.label.toLowerCase()} videos`
          }
          description={
            sorted.length === 0
              ? "Pick a template to create your first AI video. Your renders will appear here."
              : "Try another filter to see the rest of your library."
          }
          action={
            sorted.length === 0 ? (
              <Link
                href="/dashboard/templates"
                className="inline-flex items-center rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent/50 hover:bg-surface-2"
              >
                Browse templates
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,0.7fr))] gap-4 border-b border-line bg-surface-2/50 px-6 py-3 font-mono text-[10px] uppercase tracking-wider text-faint md:grid">
            <span>Video</span>
            <span>Status</span>
            <span>Model</span>
            <span>Credits</span>
            <span>Created</span>
          </div>

          <div className="divide-y divide-line">
            {filtered.map((generation) => {
              const isCompleted =
                generation.status?.toUpperCase() === "COMPLETED"

              return (
                <div
                  key={generation.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-2/40 md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,0.7fr))] md:items-center md:gap-4 md:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-base-soft">
                      {isCompleted ? (
                        <Download className="h-4 w-4 text-accent" />
                      ) : (
                        <Film className="h-4 w-4 text-muted" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-medium text-foreground">
                        {generation.templateVersion?.name ||
                          generation.template?.slug ||
                          "Untitled video"}
                      </p>
                      <p className="truncate font-mono text-[10px] uppercase tracking-wider text-faint">
                        {generation.templateVersion?.durationSeconds ?? 0}s ·{" "}
                        {generation.modelId || "Model"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <GenerationStatusBadge status={generation.status} />
                  </div>

                  <div className="hidden text-xs text-muted md:block">
                    {generation.providerKey || "—"}
                  </div>

                  <div className="text-xs text-muted">
                    {generation.creditsSpent ?? generation.creditsReserved ?? 0} cr
                  </div>

                  <div className="text-xs text-muted">
                    {formatDate(generation.createdAt)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
