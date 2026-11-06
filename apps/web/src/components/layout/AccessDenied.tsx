"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

export function AccessDenied({ requiredPermission }: { requiredPermission?: string }) {
  const router = useRouter()

  return (
    <div className="rounded-2xl border border-line bg-surface p-12 text-center">
      <h1 className="font-display text-lg font-semibold text-foreground">
        Access Denied
      </h1>
      <p className="mt-2 text-sm text-muted">
        You do not have permission to access this page.
        {requiredPermission ? ` Required permission: ${requiredPermission}` : ""}
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          onClick={() => router.replace("/")}
          className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Back to home
        </button>
        <Link
          href="/"
          className="rounded-full border border-line px-5 py-2 text-sm font-medium text-muted transition-colors hover:text-foreground"
        >
          Dismiss
        </Link>
      </div>
    </div>
  )
}
