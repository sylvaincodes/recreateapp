"use client"

import { api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { GenerationsTable } from "@/components/modules/admin"

const DEFAULT_GENERATIONS: any[] = []

export default function AdminGenerationsPage() {
  const router = useRouter()
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [generations, setGenerations] = useState(DEFAULT_GENERATIONS)

  useEffect(() => {
    api.admin.me()
      .then((profile) => {
        if (profile.role === "ADMIN") {
          setIsAuthenticated(true)
          return api.admin.generations.getAll()
        }
        router.push("/admin/login")
      })
      .then((data) => {
        setGenerations(data || DEFAULT_GENERATIONS)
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

  return <GenerationsTable session={null} generations={generations} />
}
