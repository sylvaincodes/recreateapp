"use client"

import { useState } from "react"
import type { AdminGeneration, AdminSession } from "@repo/shared"

interface GenerationsTableProps {
  session: AdminSession | null
  generations: AdminGeneration[]
}

export function GenerationsTable({ generations }: GenerationsTableProps) {
  const [filter, setFilter] = useState<"ALL" | "COMPLETED" | "PROCESSING" | "FAILED">("ALL")
  const [selectedVideo, setSelectedVideo] = useState<string | null>(null)

  const filteredGenerations = generations.filter((g) => {
    if (filter === "COMPLETED") return g.status === "COMPLETED"
    if (filter === "FAILED") return g.status === "FAILED"
    if (filter === "PROCESSING") {
      return ["QUEUED", "VALIDATING", "SUBMITTED", "PROCESSING", "DOWNLOADING"].includes(g.status)
    }
    return true
  })

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Operations
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Generations Monitor
          </h1>
          <p className="mt-2 text-sm text-muted">
            Track user generation requests, AI provider queue status, and video outputs.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-line pb-4">
        {(["ALL", "COMPLETED", "PROCESSING", "FAILED"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`rounded-full px-4 py-1.5 font-mono text-xs uppercase tracking-wider font-semibold transition-colors ${
              filter === tab
                ? "bg-surface-2 text-foreground border border-line-strong"
                : "text-muted hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filteredGenerations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-12 text-center text-sm text-muted">
          No generations found for filter &quot;{filter}&quot;.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-surface-2/60 text-muted font-mono text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Generation</th>
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Template / Model</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Credits</th>
                <th className="px-6 py-4 text-right">Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {filteredGenerations.map((g) => {
                const date = g.createdAt ? new Date(g.createdAt).toLocaleString() : "-"
                const outputSrc = g.outputAsset?.storageKey

                return (
                  <tr key={g.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-mono text-xs text-foreground font-semibold">
                        {g.id.slice(0, 8)}…
                      </p>
                      <p className="font-mono text-[11px] text-faint">{date}</p>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-xs text-foreground font-medium">
                        {g.user?.email || "dev-user"}
                      </p>
                      <span className="font-mono text-[10px] uppercase text-faint">
                        {g.user?.role || "USER"}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <p className="font-display text-xs font-semibold text-foreground">
                        {g.templateVersion?.name || g.template?.slug || "Custom Template"}
                      </p>
                      <p className="font-mono text-[11px] text-faint truncate max-w-[180px]">
                        {g.modelId}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          g.status === "COMPLETED"
                            ? "bg-green-500/10 text-green-400 border border-green-500/20"
                            : g.status === "FAILED"
                              ? "bg-red-500/10 text-red-400 border border-red-500/20"
                              : "bg-cyan/10 text-cyan border border-cyan/20 animate-pulse"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            g.status === "COMPLETED"
                              ? "bg-green-400"
                              : g.status === "FAILED"
                                ? "bg-red-400"
                                : "bg-cyan"
                          }`}
                        />
                        {g.status}
                      </span>
                    </td>

                    <td className="px-6 py-4 font-mono text-xs">
                      <span className="text-accent">{g.creditsSpent || g.creditsReserved || 10}</span>
                      <span className="text-faint"> cr</span>
                    </td>

                    <td className="px-6 py-4 text-right">
                      {outputSrc ? (
                        <button
                          onClick={() => setSelectedVideo(outputSrc)}
                          className="rounded-lg bg-surface-2 border border-line-strong px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/40 hover:text-accent transition-colors"
                        >
                          ▶ Watch Video
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-faint">-</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="relative max-w-sm w-full rounded-2xl border border-line bg-surface p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-xs uppercase tracking-wider text-accent">
                Video Output Player
              </span>
              <button
                onClick={() => setSelectedVideo(null)}
                className="text-muted hover:text-foreground text-sm font-bold"
              >
                ✕
              </button>
            </div>
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-base">
              <video
                src={selectedVideo}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
