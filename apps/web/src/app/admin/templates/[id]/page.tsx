"use client"

import { api } from "@/lib/api"
import { useEffect, useState } from "react"
import { TemplateForm } from "@/components/modules/admin"

const DEFAULT_TEMPLATE: any = {
  id: "",
  slug: "",
  status: "DRAFT",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}

export default function AdminTemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)

  useEffect(() => {
    let cancelled = false

    params
      .then(({ id }) => api.admin.templates.getById(id))
      .then((data) => {
        if (!cancelled) setTemplate(data || DEFAULT_TEMPLATE)
      })
      .catch(() => {
        if (!cancelled) setTemplate(DEFAULT_TEMPLATE)
      })

    return () => {
      cancelled = true
    }
  }, [params])

  return <TemplateForm mode="edit" session={null} template={template} />
}
