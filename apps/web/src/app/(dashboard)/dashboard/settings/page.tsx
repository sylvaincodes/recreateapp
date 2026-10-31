"use client"

import { useEffect, useState } from "react"
import { api, type Me } from "@/lib/api"
import { SettingsPanel } from "@/components/modules/dashboard"

export default function DashboardSettingsPage() {
  const [profile, setProfile] = useState<Me | null>(null)

  useEffect(() => {
    let cancelled = false

    api
      .me()
      .then((data) => {
        if (cancelled) return
        setProfile(data)
      })
      .catch(() => {
        // Keep the empty profile state when the request fails.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return <SettingsPanel profile={profile} />
}
