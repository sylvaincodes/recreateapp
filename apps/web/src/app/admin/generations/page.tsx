"use client"

import { api } from "@/lib/api"
import { useEffect, useState } from "react"
import { GenerationsTable } from "@/components/modules/admin"

const DEFAULT_GENERATIONS: any[] = []

export default function AdminGenerationsPage() {
  const [generations, setGenerations] = useState(DEFAULT_GENERATIONS)

  useEffect(() => {
    api.admin.generations
      .getAll()
      .then((data) => setGenerations(data || DEFAULT_GENERATIONS))
      .catch(() => {
        // Keep the empty state when the endpoint is unavailable.
      })
  }, [])

  return <GenerationsTable session={null} generations={generations} />
}
