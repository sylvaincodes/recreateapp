"use client"

import { ArrowLeft, LogOut, Menu, X } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { authClient } from "@/lib/auth-client"
import {
  ADMIN_NAV_ITEMS,
  fetchProfile,
  clearProfileCache,
  getNavItemsForRole,
  type NavItem,
} from "@/lib/permissions"
import { AccessDenied } from "./AccessDenied"

const SIGN_OUT_TIMEOUT_MS = 4_000

type AuthStatus = "checking" | "authorized" | "denied" | "error"

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<AuthStatus>("checking")
  const [retryKey, setRetryKey] = useState(0)
  const [profile, setProfile] = useState<{ role: string } | null>(null)
  const [navItems, setNavItems] = useState<NavItem[]>([])

  useEffect(() => {
    if (pathname === "/admin/login") return

    let cancelled = false

    void (async () => {
      const p = await fetchProfile()
      if (cancelled) return
      setProfile(p)
      if (!p) {
        setStatus("error")
        return
      }
      setNavItems(getNavItemsForRole(p.role as string))
      setStatus("authorized")
    })()

    return () => {
      cancelled = true
    }
  }, [pathname, retryKey])

  // Compute access during render - no setState in effect
  let computedStatus = status
  if (status === "authorized" && profile && navItems.length > 0) {
    const hasAccess = navItems.some(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    if (!hasAccess) {
      computedStatus = "denied"
    }
  }

  if (pathname === "/admin/login") {
    return <>{children}</>
  }

  const handleSignOut = async () => {
    try {
      await Promise.race([
        authClient.signOut(),
        new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
      ])
    } catch {
      // Always clear local state and leave the admin area below.
    } finally {
      clearProfileCache()
      router.replace("/admin/login")
    }
  }

  if (computedStatus === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base">
        <p className="font-display text-sm text-muted">Checking access…</p>
      </div>
    )
  }

  if (computedStatus === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base px-6">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="font-display text-lg font-semibold text-foreground">
            Could not verify admin session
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

  if (computedStatus === "denied") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-base px-6">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center">
          <AccessDenied />
        </div>
      </div>
    )
  }

  const nav = (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => {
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

  const footerLinks = (
    <div className="space-y-1 border-t border-line pt-4">
      <Link
        href="/"
        onClick={() => setOpen(false)}
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to app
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
            href="/admin"
            className="flex items-baseline gap-2 font-display text-lg font-bold tracking-tight text-foreground"
          >
            Recreate
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">
              Admin
            </span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{nav}</div>
        <div className="p-4">{footerLinks}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-base/80 px-4 backdrop-blur lg:hidden">
          <Link
            href="/admin"
            className="font-display text-lg font-bold tracking-tight text-foreground"
          >
            Recreate
          </Link>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle admin menu"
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
