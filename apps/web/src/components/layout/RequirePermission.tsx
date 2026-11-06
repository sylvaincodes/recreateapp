"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { fetchProfile, canAccessPage, getRequiredPermission } from "@/lib/permissions"
import { AccessDenied } from "./AccessDenied"

export function RequirePermission({
  children,
  pathname,
}: {
  children: React.ReactNode
  pathname: string
}) {
  const router = useRouter()
  const [profile, setProfile] = useState<{ role: string } | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      const p = await fetchProfile()
      if (cancelled) return
      setProfile(p)
      setChecked(true)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  if (!checked) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Checking access…</p>
      </div>
    )
  }

  const required = getRequiredPermission(pathname)
  if (required && profile && !canAccessPage(profile.role as string, pathname)) {
    return <AccessDenied requiredPermission={required} />
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Could not verify session</p>
      </div>
    )
  }

  return <>{children}</>
}
