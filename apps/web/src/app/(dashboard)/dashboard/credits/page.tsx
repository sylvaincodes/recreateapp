"use client"

import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { CreditsPanel } from "@/components/modules/dashboard"

export default function DashboardCreditsPage() {
  const [balance, setBalance] = useState(0)

  useEffect(() => {
    let cancelled = false

    api.credits
      .getBalance()
      .then((data) => {
        if (cancelled) return
        setBalance(data?.balance ?? 0)
      })
      .catch(() => {
        // Keep the default balance when the endpoint is unavailable.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return <CreditsPanel balance={balance} />
}
