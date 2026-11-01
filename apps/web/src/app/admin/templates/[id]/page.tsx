"use client"

import { ApiError, api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import type { AdminTemplate } from "@repo/shared"
import { TemplateForm } from "@/components/modules/admin"

const DEFAULT_TEMPLATE: AdminTemplate = {
  id: "",
  slug: "",
  status: "DRAFT",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}

type PageStatus = "loading" | "ready" | "error"

export default function AdminTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const router = useRouter()
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)
  const [status, setStatus] = useState<PageStatus>("loading")
  const [retryKey, setRetryKey] = useState(0)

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

  return <TemplateForm mode="edit" session={null} template={template} />
}
