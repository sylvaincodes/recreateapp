"use client"

import Image from "next/image"
import Link from "next/link"
import { ApiError, api } from "@/lib/api"
import { useState } from "react"
import type { AdminSession, AdminTemplate, TemplateStatus } from "@repo/shared"

type TemplateFilter = "ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED"

interface TemplatesTableProps {
  session: AdminSession | null
  templates: AdminTemplate[]
  filter: TemplateFilter
  onFilterChange: (filter: TemplateFilter) => void
  counts?: Partial<Record<TemplateStatus, number>>
  onChanged?: () => void
  onRefresh?: () => void
}

export function TemplatesTable({
  templates,
  filter,
  onFilterChange,
  counts,
  onChanged,
  onRefresh,
}: TemplatesTableProps) {
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    setActionLoadingId(id)
    setError(null)
    try {
      await fn()
      onChanged?.()
    } catch (e: unknown) {
      if (e instanceof ApiError) {
        setError(e.issues.length > 0 ? e.issues.map((i) => i.message).join(" ") : e.message)
      } else {
        setError(String(e))
      }
    } finally {
      setActionLoadingId(null)
    }
  }

  const totalTemplates =
    counts?.DRAFT || counts?.TESTING || counts?.PUBLISHED || counts?.ARCHIVED
      ? (counts.DRAFT ?? 0) +
        (counts.TESTING ?? 0) +
        (counts.PUBLISHED ?? 0) +
        (counts.ARCHIVED ?? 0)
      : templates.length

  const countFor = (tab: TemplateFilter) =>
    tab === "ALL" ? totalTemplates : (counts?.[tab] ?? 0)

  const handlePublish = async (id: string) => {
    await runAction(id, () => api.admin.templates.publish(id))
  }

  const handleUnpublish = async (id: string) => {
    await runAction(id, () => api.admin.templates.unpublish(id))
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to archive "${name}"?`)) return
    await runAction(id, () => api.admin.templates.delete(id))
  }

  const handleCreateVersion = async (id: string) => {
    await runAction(id, () => api.admin.templates.createVersion(id))
  }

  const handlePublishDraft = async (id: string) => {
    await runAction(id, () => api.admin.templates.publish(id))
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Catalog Management
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Video Templates
          </h1>
          <p className="mt-2 text-sm text-muted">
            Configure prompt templates, input placeholder variables, and publish to the public library.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/templates/new"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim shadow-sm"
          >
            <span>+</span>
            <span>New Template</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400 mb-4">
          {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div className="flex items-center gap-2">
          {(["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => onFilterChange(tab)}
              className={`rounded-full px-4 py-1.5 font-mono text-xs uppercase tracking-wider font-semibold transition-colors ${
                filter === tab
                  ? "bg-surface-2 text-foreground border border-line-strong"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {tab} ({countFor(tab)})
            </button>
          ))}
        </div>

        <button
          onClick={onRefresh}
          className="text-xs text-muted hover:text-foreground transition-colors font-mono"
        >
          ↻ Refresh
        </button>
      </div>

      {/* Templates Table */}
      {templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/30 p-12 text-center">
          <p className="font-display text-base font-semibold text-foreground">
            No templates found
          </p>
          <p className="mt-1 text-sm text-muted">
            {filter === "ALL"
              ? "Get started by creating your first AI recreation template."
              : `No templates currently matching filter "${filter}".`}
          </p>
          <Link
            href="/admin/templates/new"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-xs font-semibold text-black hover:bg-accent-dim"
          >
            Create Template →
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-surface-2/60 text-muted font-mono text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Template</th>
                <th className="px-6 py-4">Model & Format</th>
                <th className="px-6 py-4">Inputs</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Generations</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {templates.map((t) => {
                const version = t.activeVersion
                const poster =
                  version?.posterUrl ||
                  version?.settingsJson?.posterUrl ||
                  "/Edit_image_removing_phone_8a471e64.jpg"
                const inputSchema = version?.inputSchemaJson
                const inputCount =
                  version?.inputs?.length ||
                  (Array.isArray(inputSchema) ? inputSchema.length : 0)

                const isActionLoading = actionLoadingId === t.id

                return (
                  <tr
                    key={t.id}
                    className="hover:bg-surface-2/40 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3.5">
                        <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg border border-line bg-base">
                          <Image
                            src={poster}
                            alt=""
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/templates/${t.id}`}
                            className="font-display font-semibold text-foreground hover:text-accent transition-colors block truncate max-w-xs"
                          >
                            {version?.name || t.slug}
                          </Link>
                          <p className="font-mono text-xs text-faint truncate">
                            /{t.slug}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <p className="font-mono text-xs text-foreground truncate max-w-[180px]">
                        {version?.modelId || "fal-ai/kling-video/v1.6/pro"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {version?.aspectRatio || "9:16"} · {version?.durationSeconds || 10}s ·{" "}
                        <span className="text-accent">{version?.creditCost || 10} credits</span>
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-md bg-surface-2 px-2.5 py-1 font-mono text-xs text-muted">
                        {inputCount} {inputCount === 1 ? "input" : "inputs"}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          t.status === "PUBLISHED"
                            ? "bg-accent/10 text-accent border border-accent/30"
                            : t.status === "ARCHIVED"
                              ? "bg-surface-2 text-faint border border-line"
                              : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            t.status === "PUBLISHED"
                              ? "bg-accent"
                              : t.status === "ARCHIVED"
                                ? "bg-faint"
                                : "bg-yellow-400"
                          }`}
                        />
                        {t.status}
                      </span>
                    </td>

                    <td className="px-6 py-4 font-mono text-xs text-muted">
                      {t.generationCount ?? 0}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2.5 flex-wrap">
                        {t.status === "DRAFT" ? (
                          <button
                            onClick={() => handlePublish(t.id)}
                            disabled={isActionLoading}
                            className="rounded-lg bg-accent/15 border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-black transition-all disabled:opacity-50"
                          >
                            {isActionLoading ? "…" : "Publish"}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleUnpublish(t.id)}
                            disabled={isActionLoading}
                            className="rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors disabled:opacity-50"
                          >
                            {isActionLoading ? "…" : "Unpublish"}
                          </button>
                        )}

                        {t.status === "PUBLISHED" && !t.draftVersionId ? (
                          <button
                            onClick={() => handleCreateVersion(t.id)}
                            disabled={isActionLoading}
                            title="Create a new draft version from this published template"
                            className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-foreground transition-colors disabled:opacity-50"
                          >
                            New version
                          </button>
                        ) : null}

                        {t.draftVersionId ? (
                          <button
                            onClick={() => handlePublishDraft(t.id)}
                            disabled={isActionLoading}
                            title="Publish the draft version"
                            className="rounded-lg bg-accent/15 border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-black transition-all disabled:opacity-50"
                          >
                            Publish draft
                          </button>
                        ) : null}

                        <Link
                          href={`/admin/templates/${t.id}`}
                          className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:border-line-strong hover:text-foreground transition-colors"
                        >
                          Edit
                        </Link>

                        <button
                          onClick={() => handleDelete(t.id, version?.name || t.slug)}
                          disabled={isActionLoading}
                          title="Archive Template"
                          className="rounded-lg p-1.5 text-muted hover:bg-red-500/10 hover:text-red-400 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
