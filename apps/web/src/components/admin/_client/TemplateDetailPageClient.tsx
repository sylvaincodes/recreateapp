"use client"

import { ApiError, api } from "@/lib/api"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import type { AdminTemplate } from "@repo/shared"
import { TemplateForm } from "@/components/modules/admin"

const DEFAULT_TEMPLATE: AdminTemplate = {
  id: "",
  slug: "",
  status: "DRAFT",
  accessLevel: "FREE",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  customerCostMicros: 0,
  creditCost: 0,
  estimatedProviderCostMicros: 0,
}

type PageStatus = "loading" | "ready" | "error"

export function TemplateDetailPageClient({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const router = useRouter()
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)
  const [status, setStatus] = useState<PageStatus>("loading")
  const [retryKey, setRetryKey] = useState(0)
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      const { id } = await params
      try {
        const data = await api.admin.templates.getById(id)
        if (cancelled) return
        setTemplate(data || DEFAULT_TEMPLATE)
        setStatus("ready")
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/admin/login")
          return
        }
        if (error instanceof ApiError && error.status === 403) {
          router.replace("/")
          return
        }
        setStatus("error")
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [params, retryKey, router])

  if (status === "loading") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Loading template…</p>
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load template
        </h1>
        <p className="mt-2 text-sm text-muted">
          The template may not exist, or the API may be unavailable.
        </p>
        <button
          onClick={() => {
            setStatus("loading")
            setRetryKey((key) => key + 1)
          }}
          className="mt-5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Retry
        </button>
      </div>
    )
  }

  const isPublished = template.status === "PUBLISHED"
  const hasDraft = Boolean(template.draftVersionId)

  const handleCreateVersion = async () => {
    setActionLoadingId(template.id)
    setError(null)
    try {
      await api.admin.templates.createVersion(template.id)
      setRetryKey((key) => key + 1)
    } catch (error) {
      if (error instanceof ApiError) {
        setError(
          error.issues.length > 0
            ? error.issues.map((i) => i.message).join(" ")
            : error.message,
        )
      } else {
        setError(String(error))
      }
    } finally {
      setActionLoadingId(null)
    }
  }

  const handlePublishDraft = async () => {
    setActionLoadingId(template.id)
    setError(null)
    try {
      await api.admin.templates.publish(template.id)
      setRetryKey((key) => key + 1)
    } catch (error) {
      if (error instanceof ApiError) {
        setError(
          error.issues.length > 0
            ? error.issues.map((i) => i.message).join(" ")
            : error.message,
        )
      } else {
        setError(String(error))
      }
    } finally {
      setActionLoadingId(null)
    }
  }

  const isActionLoading = actionLoadingId === template.id

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/templates"
              className="font-mono text-xs text-muted transition-colors hover:text-foreground"
            >
              Templates Catalog
            </Link>
            <span className="text-faint">/</span>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
              Creator Studio
            </span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Edit AI Recreation Template
          </h1>
          <p className="mt-2 text-sm text-muted">
            Define the model, reference media, prompt structure, and client
            customization inputs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isPublished && !hasDraft && (
            <button
              onClick={handleCreateVersion}
              disabled={isActionLoading}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
            >
              {isActionLoading ? "…" : "Create new version"}
            </button>
          )}
          {hasDraft && (
            <button
              onClick={handlePublishDraft}
              disabled={isActionLoading}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
            >
              {isActionLoading ? "…" : "Publish draft"}
            </button>
          )}
          <Link
            href="/admin/templates"
            className="inline-flex items-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground hover:border-line-strong"
          >
            Cancel
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400 mb-4">
          {error}
        </div>
      )}

      {isPublished && !hasDraft && (
        <div className="rounded-xl border border-line-strong bg-surface-2/40 p-4">
          <p className="font-mono text-xs text-faint">
            Published versions are immutable. Create a new version to edit this
            template, then publish it.
          </p>
        </div>
      )}

      <TemplateForm mode="edit" session={null} template={template} />
    </div>
  )
}
