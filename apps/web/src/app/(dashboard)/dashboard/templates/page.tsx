"use client"

import { useEffect, useState } from "react"
import type { AdminTemplate } from "@repo/shared"
import { api } from "@/lib/api"
import { TemplateGallery } from "@/components/modules/dashboard"

export default function DashboardTemplatesPage() {
  const [templates, setTemplates] = useState<AdminTemplate[]>([])

  useEffect(() => {
    let cancelled = false

    api.templates
      .getAll()
      .then((data) => {
        if (cancelled) return
        setTemplates((data as AdminTemplate[]) ?? [])
      })
      .catch(() => {
        // Keep the empty state when the endpoint is unavailable.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return <TemplateGallery templates={templates} />
}
