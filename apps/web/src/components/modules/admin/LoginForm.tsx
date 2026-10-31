"use client"

import { api } from "@/lib/api"
import { useState, useEffect } from "react"
import Link from "next/link"
import type { AdminLoginInput } from "@repo/shared"

export function LoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSignIn = (provider: string) => {
    window.location.href = `/api/auth/sign-in?provider=${provider}&callbackUrl=/admin`
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const payload: AdminLoginInput = { email, password }
      await api.auth.signIn(payload)
      window.location.href = "/admin"
    } catch {
      setError("Admin login failed. Please verify credentials.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mt-8 flex flex-col gap-4">
      <button
        onClick={() => handleSignIn("google")}
        className="w-full flex items-center justify-center gap-3 rounded-xl border border-line-strong bg-base px-4 py-3 text-sm font-semibold text-foreground outline-none focus:border-accent/60 hover:bg-surface-2 transition-colors"
      >
        <span className="text-sm">Continue with Google</span>
      </button>

      <button
        onClick={() => handleSignIn("github")}
        className="w-full flex items-center justify-center gap-3 rounded-xl border border-line-strong bg-base px-4 py-3 text-sm font-semibold text-foreground outline-none focus:border-accent/60 hover:bg-surface-2 transition-colors"
      >
        <span className="text-sm">Continue with GitHub</span>
      </button>

      <div className="relative my-6 flex items-center justify-center">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-line" />
        </div>
        <span className="relative bg-surface px-3 font-mono text-[10px] uppercase tracking-widest text-faint">
          or
        </span>
      </div>

      <form onSubmit={handlePasswordLogin} className="mt-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="admin-email"
            className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
          >
            Email address
          </label>
          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="admin@recreate.local"
            className="w-full rounded-xl border border-line-strong bg-base px-4 py-3 text-sm text-foreground outline-none placeholder:text-faint transition-colors focus:border-accent/60"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="admin-password"
            className="font-display text-xs font-semibold uppercase tracking-wider text-muted"
          >
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="w-full rounded-xl border border-line-strong bg-base px-4 py-3 text-sm text-foreground outline-none placeholder:text-faint transition-colors focus:border-accent/60"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-black transition-all hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign In with Email"}
        </button>
      </form>
    </div>
  )
}
