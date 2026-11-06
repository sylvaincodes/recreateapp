"use client"

import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Menu, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import { api } from "@/lib/api"
import { ProfileWithRole, fetchProfile, canAccessPage } from "@/lib/permissions"

type Session = {
  user: { id: string; email: string; name?: string | null; role?: string } | null
  expires: string | null
} | null

const navLinks = [
  { href: "/templates", label: "Templates" },
]

const adminNavItems = [
  { href: "/admin", label: "Dashboard", permission: "settings:manage" },
  { href: "/admin/templates", label: "Templates", permission: "templates:read" },
  { href: "/admin/generations", label: "Generations", permission: "generations:read_all" },
  { href: "/admin/accounts", label: "Accounts", permission: "users:read" },
]

export function Navbar({
  session,
}: {
  session?: Session;
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [authProfile, setAuthProfile] = useState<ProfileWithRole | null>(null)
  const isAdmin = !!session

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await authClient.getSession()
        if (!cancelled && result?.data?.user) {
          setIsLoggedIn(true)
        }
        const { fetchProfile } = await import("@/lib/permissions")
        const p = await fetchProfile()
        if (!cancelled && p) {
          setAuthProfile(p)
        }
      } catch {
        // Treat session lookup failures as logged out.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleSignOut = async () => {
    await authClient.signOut()
    api.signOut()
    setOpen(false)
    router.push("/")
  }

  const visibleAdminItems = adminNavItems.filter((item) => {
    if (!item.permission) return true
    if (!authProfile) return false
    return canAccessPage(authProfile.role as string, item.href)
  })

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line bg-base/80 backdrop-blur supports-[backdrop-filter]:bg-base/60">
      <div className="container mx-auto px-4 py-4">
        <nav className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link
              href={isAdmin ? "/admin" : "/marketing"}
              className="flex items-center gap-2"
            >
              <Image
                src="/logo/logo-r-only.svg"
                alt="Recreate"
                width={32}
                height={32}
                className="h-8 w-8"
              />
              <span className="font-display font-bold text-lg tracking-tight text-foreground">
                Recreate
              </span>
            </Link>
          </div>

          {isAdmin ? (
            <div className="hidden md:flex items-center gap-6">
              {visibleAdminItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-sm text-muted hover:text-accent transition-colors"
                >
                  {item.label}
                </Link>
              ))}
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted font-mono">
                  {session?.user?.email}
                </span>
                <button
                  onClick={handleSignOut}
                  className="rounded-full p-2 text-muted hover:text-red-400 transition-colors"
                  aria-label="Sign out"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-6">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-sm text-muted hover:text-accent transition-colors"
                >
                  {link.label}
                </Link>
              ))}
              <div className="flex items-center gap-3">
                {isLoggedIn ? (
                  <Link href="/dashboard">
                    <Button variant="outline" size="sm" className="h-9 px-3">
                      Dashboard
                    </Button>
                  </Link>
                ) : (
                  <Link href="/auth/signin">
                    <Button variant="outline" size="sm" className="h-9 px-3">
                      Sign in
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="md:hidden flex items-center gap-2">
            <button
              onClick={() => setOpen((o) => !o)}
              className="rounded-full p-2 text-muted hover:text-accent transition-colors"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </nav>

        {open && (
          <div
            className="md:hidden absolute top-full left-0 right-0 border-t border-line bg-base py-4 px-4 space-y-2"
          >
            {(isAdmin ? visibleAdminItems : navLinks).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="block text-sm text-muted hover:text-accent transition-colors px-3 py-2 rounded-lg"
              >
                {item.label}
              </Link>
            ))}
            {isAdmin ? (
              <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-line/50">
                <span className="text-xs text-muted font-mono">
                  {session?.user?.email}
                </span>
                <button
                  onClick={handleSignOut}
                  className="text-xs text-muted hover:text-red-400"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 px-3 py-2 rounded-lg border border-line/50">
                <Link
                  href={isLoggedIn ? "/dashboard" : "/auth/signin"}
                  onClick={() => setOpen(false)}
                  className="text-sm text-muted hover:text-accent transition-colors"
                >
                  {isLoggedIn ? "Dashboard" : "Sign in"}
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  )
}






