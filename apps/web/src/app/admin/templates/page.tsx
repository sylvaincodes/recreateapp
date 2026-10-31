"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { TemplatesTable } from "@/components/modules/admin"

const DEFAULT_TEMPLATES: any[] = []

export default function AdminTemplatesPage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES)

  useEffect(() => {
    api.admin.me()
      .then((profile) => {
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
          return api.admin.templates.getAll()
        }
        router.push("/admin/login")
      })
      .then((data) => {
        setTemplates(data || DEFAULT_TEMPLATES)
      })
      .catch(() => {
        router.push("/admin/login")
      })
  }, [])

  if (isAuthenticated === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base">
        <div className="text-center">
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Loading…
          </h2>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return <TemplatesTable session={null} templates={templates} />
}
