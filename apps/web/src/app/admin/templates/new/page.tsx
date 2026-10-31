"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { TemplateForm } from "@/components/modules/admin"

export default function AdminNewTemplatePage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)

  useEffect(() => {
    api.admin.me()
      .then((profile) => {
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
        } else {
          router.push("/admin/login")
        }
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

  return <TemplateForm mode="create" session={null} />
}
