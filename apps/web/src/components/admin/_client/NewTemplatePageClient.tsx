"use client"

import { TemplateForm } from "@/components/modules/admin"

export function NewTemplatePageClient() {
  return (
    <div className="space-y-6">
      <TemplateForm mode="create" session={null} />
    </div>
  )
}
