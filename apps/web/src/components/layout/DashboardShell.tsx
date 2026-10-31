"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import {
  ArrowLeft,
  Clapperboard,
  Coins,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react"
import { ApiError, api, type Me } from "@/lib/api"
import { authClient } from "@/lib/auth-client"

const dashboardNavItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/templates", label: "Templates", icon: Film, exact: false },
  {
    href: "/dashboard/generations",
    label: "My Videos",
    icon: Clapperboard,
    exact: false,
  },
  { href: "/dashboard/credits", label: "Credits", icon: Coins, exact: false },
  { href: "/dashboard/settings", label: "Settings", icon: Settings, exact: false },
]

const SIGN_OUT_TIMEOUT_MS = 4_000

type AuthStatus = "checking" | "authorized" | "error"

function isActive(pathname: string, href: string, exact: boolean) {
  if (exact) return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<AuthStatus>("checking")
  const [profile, setProfile] = useState<Me | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    api.me()
      .then((me) => {
        if (cancelled) return
        setProfile(me)
        setStatus("authorized")
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          const next = encodeURIComponent(pathname || "/dashboard")
          router.replace(`/auth/signin?next=${next}`)
          return
        }
        if (error instanceof ApiError && error.status === 403) {
          router.replace("/")
          return
        }
        setStatus("error")
      })

    return () => {
      cancelled = true
    }
  }, [pathname, retryKey, router])

  const handleSignOut = async () => {
    try {
      await Promise.race([
        authClient.signOut(),
        new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
      ])
    } catch {
      // Always clear local state and leave the dashboard below.
    } finally {
      api.signOut()
      window.location.assign("/auth/signin")
    }
  }

  if (status === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base">
        <p className="font-display text-sm text-muted">Loading your studio…</p>
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base px-6">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="font-display text-lg font-semibold text-foreground">
            Could not load your dashboard
          </h1>
          <p className="mt-2 text-sm text-muted">
            Check that the API is running, then try again.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              onClick={() => {
                setStatus("checking")
                setRetryKey((key) => key + 1)
              }}
              className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
            >
              Retry
            </button>
            <button
              onClick={handleSignOut}
              className="rounded-full border border-line-strong px-5 py-2 text-sm font-medium text-muted transition-colors hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    )
  }

  const nav = (
    <nav className="flex flex-col gap-1">
      {dashboardNavItems.map((item) => {
        const Icon = item.icon
        const active = isActive(pathname, item.href, item.exact)
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-accent/10 text-accent"
                : "text-muted hover:bg-surface hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        )
      })}
    </nav>
  )

  const userCard = (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
        Signed in as
      </p>
      <p className="mt-1 truncate text-xs font-medium text-foreground">
        {profile?.email}
      </p>
    </div>
  )

  const footerLinks = (
    <div className="space-y-1 border-t border-line pt-4">
      {userCard}
      <Link
        href="/"
        onClick={() => setOpen(false)}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to site
      </Link>
      <button
        onClick={handleSignOut}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted transition-colors hover:bg-surface hover:text-red-400"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-base">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-base-soft lg:flex">
        <div className="flex h-16 items-center border-b border-line px-6">
          <Link
            href="/dashboard"
            className="flex items-baseline gap-2 font-display text-lg font-bold tracking-tight text-foreground"
          >
            Recreate
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">
              Studio
            </span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{nav}</div>
        <div className="p-4">{footerLinks}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-base/80 px-4 backdrop-blur lg:hidden">
          <Link
            href="/dashboard"
            className="font-display text-lg font-bold tracking-tight text-foreground"
          >
            Recreate
          </Link>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle dashboard menu"
            className="rounded-full p-2 text-muted transition-colors hover:text-accent"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {open && (
          <div
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
            onClick={() => setOpen(false)}
          >
            <div
              className="absolute left-0 top-16 h-[calc(100%-4rem)] w-64 border-r border-line bg-base-soft p-4"
              onClick={(e) => e.stopPropagation()}
            >
              {nav}
              <div className="mt-4">{footerLinks}</div>
            </div>
          </div>
        )}

        <main className="flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
