"use client"

import Link from "next/link"
import { useState } from "react"
import type { AdminGeneration, GenerationSummary } from "@repo/shared"
import { Clapperboard, Download, Film, Info, Play } from "lucide-react"
import { downloadVideo, videoFileName } from "@/lib/download-video"
import { EmptyState } from "./EmptyState"
import { GenerationStatusBadge } from "./StatusBadge"
import { GenerationVideoModal } from "./GenerationVideoModal"
import { IconActionButton } from "./IconActionButton"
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
  summary,
  filter,
  onFilterChange,
}: {
  generations: AdminGeneration[]
  summary: GenerationSummary | null
  filter: Filter
  onFilterChange: (filter: Filter) => void
}) {
  const [selected, setSelected] = useState<AdminGeneration | null>(null)
  const [modalMode, setModalMode] = useState<"player" | "details">("details")

  const total = summary?.total ?? generations.length
  const completed =
    summary?.completed ??
    generations.filter(
      (generation) => generation.status?.toUpperCase() === "COMPLETED",
    ).length
  const creditsUsed =
    summary?.creditsUsed ??
    generations.reduce(
      (amount, generation) => amount + (generation.creditsSpent || 0),
      0,
    )

  const filterCounts: Record<Filter, number> = {
    ALL: total,
    ACTIVE:
      summary?.active ??
      generations.filter((generation) =>
        matchesFilter(generation, "ACTIVE"),
      ).length,
    COMPLETED: completed,
    FAILED:
      summary?.failed ??
      generations.filter((generation) =>
        matchesFilter(generation, "FAILED"),
      ).length,
  }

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
            {total}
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
          const count = filterCounts[item.key]

          return (
            <button
              key={item.key}
              onClick={() => onFilterChange(item.key)}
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

      {generations.length === 0 ? (
        <EmptyState
          icon={<Clapperboard className="h-5 w-5" />}
          title={
            total === 0
              ? "No videos yet"
              : `No ${FILTERS.find((item) => item.key === filter)?.label.toLowerCase()} videos`
          }
          description={
            total === 0
              ? "Pick a template to create your first AI video. Your renders will appear here."
              : "Try another filter to see the rest of your library."
          }
          action={
            total === 0 ? (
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
          <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,0.7fr))_auto] gap-4 border-b border-line bg-surface-2/50 px-6 py-3 font-mono text-[10px] uppercase tracking-wider text-faint md:grid">
            <span>Video</span>
            <span>Status</span>
            <span>Model</span>
            <span>Credits</span>
            <span>Created</span>
            <span>Actions</span>
          </div>

          <div className="divide-y divide-line">
            {generations.map((generation) => {
              const isCompleted =
                generation.status?.toUpperCase() === "COMPLETED"

              return (
                <div
                  key={generation.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-2/40 md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,0.7fr))_auto] md:items-center md:gap-4 md:px-6"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-base-soft">
                      {isCompleted ? (
                        <Play className="h-4 w-4 text-accent" />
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
                        {generation.templateVersion?.durationSeconds ?? 0}s
                      </p>
                    </div>
                  </div>

                  <div>
                    <GenerationStatusBadge status={generation.status} />
                  </div>

                  <div className="min-w-0 text-xs text-muted">
                    <span className="block truncate text-foreground">
                      {generation.templateVersion?.modelId ||
                        generation.modelId ||
                        "—"}
                    </span>
                    <span className="block truncate font-mono text-[10px] uppercase tracking-wider text-faint">
                      {generation.providerKey || ""}
                    </span>
                  </div>

                  <div className="text-xs text-muted">
                    {generation.creditsSpent ?? generation.creditsReserved ?? 0} cr
                  </div>

                  <div className="text-xs text-muted">
                    {formatDate(generation.createdAt)}
                  </div>

                  <div className="flex items-center gap-1.5 md:justify-end">
                    <IconActionButton
                      label="Play video"
                      icon={<Play className="h-4 w-4 fill-current" />}
                      disabled={!isCompleted || !generation.outputUrl}
                      tooltipAlign="right"
                      onClick={() => {
                        setModalMode("player")
                        setSelected(generation)
                      }}
                    />
                    <IconActionButton
                      label="View details"
                      icon={<Info className="h-4 w-4" />}
                      tooltipAlign="right"
                      onClick={() => {
                        setModalMode("details")
                        setSelected(generation)
                      }}
                    />
                    <IconActionButton
                      label="Download video"
                      icon={<Download className="h-4 w-4" />}
                      disabled={!isCompleted || !generation.outputUrl}
                      tooltipAlign="right"
                      onClick={() => {
                        if (generation.outputUrl) {
                          void downloadVideo(
                            generation.outputUrl,
                            videoFileName(generation),
                          )
                        }
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <GenerationVideoModal
        generation={selected}
        open={selected !== null}
        onClose={() => setSelected(null)}
        initialMode={modalMode}
      />
    </div>
  )
}
