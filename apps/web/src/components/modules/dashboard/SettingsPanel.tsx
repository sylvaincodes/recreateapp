"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LogOut, Shield, UserRound } from "lucide-react"
import { api, type Me } from "@/lib/api"
import { authClient } from "@/lib/auth-client"

const SIGN_OUT_TIMEOUT_MS = 4_000

export function SettingsPanel({ profile }: { profile: Me | null }) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await Promise.race([
        authClient.signOut(),
        new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
      ])
    } catch {
      // Always clear local state and leave the dashboard below.
    } finally {
      api.signOut()
      router.replace("/auth/signin")
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Account
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Settings
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Review the profile tied to your account and manage your session.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-base-soft text-accent">
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Profile
              </h2>
              <p className="text-xs text-muted">Account details</p>
            </div>
          </div>

          <dl className="mt-6 space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
              <dt className="text-muted">Email</dt>
              <dd className="truncate font-medium text-foreground">
                {profile?.email || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
              <dt className="text-muted">Role</dt>
              <dd className="font-mono text-xs uppercase tracking-wider text-foreground">
                {profile?.role || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
              <dt className="text-muted">Status</dt>
              <dd className="font-mono text-xs uppercase tracking-wider text-accent">
                {profile?.status || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Account ID</dt>
              <dd className="truncate font-mono text-xs text-faint">
                {profile?.id || "—"}
              </dd>
            </div>
          </dl>

          {profile?.role === "ADMIN" && (
            <Link
              href="/admin"
              className="mt-6 inline-flex items-center rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent/50 hover:bg-surface-2"
            >
              Open admin panel
            </Link>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-base-soft text-cyan">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Session
              </h2>
              <p className="text-xs text-muted">Sign-in and security</p>
            </div>
          </div>

          <p className="mt-6 text-sm leading-relaxed text-muted">
            You are signed in to Recreate Studio. Signing out clears this device’s
            session and returns you to the sign-in page.
          </p>

          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </section>
      </div>
    </div>
  )
}
