"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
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
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)

  useEffect(() => {
    const load = async () => {
      const { id } = await params
      try {
        const profile = await api.admin.me()
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
          const data = await api.admin.templates.getById(id)
          setTemplate(data || DEFAULT_TEMPLATE)
        } else {
          router.push("/admin/login")
        }
      } catch {
        router.push("/admin/login")
      }
    }
    load()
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

  return <TemplateForm mode="edit" session={null} template={template} />
}
