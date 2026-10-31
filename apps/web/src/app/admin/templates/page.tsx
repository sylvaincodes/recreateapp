"use client"

import { api } from "@/lib/api"
import { useEffect, useState } from "react"
import { TemplatesTable } from "@/components/modules/admin"

const DEFAULT_TEMPLATES: any[] = []

export default function AdminTemplatesPage() {
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)

  useEffect(() => {
    api.admin.templates
      .getAll()
      .then((data) => setTemplates(data || DEFAULT_TEMPLATES))
      .catch(() => {
        // Keep the empty state when the endpoint is unavailable.
      })
  }, [])

  return <TemplatesTable session={null} templates={templates} />
}
