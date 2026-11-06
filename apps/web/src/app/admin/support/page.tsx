"use client"

import { ApiError, api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

type PageStatus = "loading" | "ready" | "error"

interface UserProfile {
  id: string
  email: string
  role: string
  status: string
  credits: number
  createdAt: string
  updatedAt: string
}

interface Generation {
  id: string
  status: string
  templateId: string
  templateVersionId: string
  modelId: string
  creditsReserved: number
  creditsSpent: number
  failureReason: string | null
  createdAt: string
  completedAt: string | null
}

const DEFAULT_PROFILE: UserProfile = {
  id: "",
  email: "",
  role: "USER",
  status: "ACTIVE",
  credits: 0,
  createdAt: "",
  updatedAt: "",
}

const ROLE_COLORS: Record<string, string> = {
  ADMIN: "text-accent",
  MODERATOR: "text-blue",
  SUPPORT: "text-purple",
  TEMPLATE_EDITOR: "text-orange",
  USER: "text-muted",
}

export default function SupportPage() {
  const router = useRouter()
  const [status, setStatus] = useState<PageStatus>("ready")
  const [retryKey, setRetryKey] = useState(0)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [generations, setGenerations] = useState<Generation[]>([])
  const [grantStatus, setGrantStatus] = useState<"idle" | "saving" | "error">("idle")
  const [grantError, setGrantError] = useState<string | null>(null)
  const [grantAmount, setGrantAmount] = useState("")
  const [grantReason, setGrantReason] = useState("")
  const userIdRef = useRef<string>("")

  const fetchUser = useCallback(async (id: string) => {
    const data = await api.support.getUserProfile(id)
    setProfile(data)
    userIdRef.current = id

    const gens = await api.support.getUserGenerations(id)
    setGenerations(gens)
    setStatus("ready")
  }, [retryKey])

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault()
    const input = (e.target as HTMLFormElement).elements.namedItem("userId") as HTMLInputElement
    const id = input.value.trim()
    if (!id) return
    setStatus("loading")
    setProfile(null)
    setGenerations([])
    fetchUser(id).catch((err) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/admin/login")
      } else if (err instanceof ApiError && err.status === 403) {
        router.replace("/")
      } else {
        setStatus("error")
        alert(err instanceof Error ? err.message : "Failed to load user")
      }
    })
  }

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault()
    setGrantStatus("saving")
    setGrantError(null)
    try {
      await api.support.grantCredits({
        userId: userIdRef.current,
        amount: parseInt(grantAmount, 10),
        reason: grantReason,
      })
      setGrantStatus("idle")
      setGrantAmount("")
      setGrantReason("")
      await fetchUser(userIdRef.current)
    } catch (err: unknown) {
      setGrantStatus("error")
      if (err instanceof Error) {
        setGrantError(err.message)
      } else {
        setGrantError("Failed to grant credits")
      }
    }
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Support
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Customer Support
          </h1>
          <p className="mt-2 text-sm text-muted">
            Look up users, view generation history, and grant support credits.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* User lookup */}
        <div className="lg:col-span-2 rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="font-display text-lg font-semibold mb-4">User Lookup</h2>
          <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
            <input
              name="userId"
              type="text"
              placeholder="User ID"
              className="flex-1 rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              className="rounded-full bg-accent px-5 py-2 text-xs font-semibold text-black hover:bg-accent-dim"
            >
              Search
            </button>
          </form>
          <p className="mt-3 text-xs text-muted">
            Enter a user ID to view their profile and generation history.
          </p>
        </div>

        {/* User profile */}
        {profile ? (
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <h2 className="font-display text-lg font-semibold mb-4">
              User Profile
            </h2>
            <dl className="divide-y divide-line">
              <div className="py-3 grid grid-cols-2 gap-4 text-sm">
                <dt className="font-mono text-muted">ID</dt>
                <dd className="font-mono text-foreground">{profile.id}</dd>
                <dt className="font-mono text-muted">Email</dt>
                <dd className="font-mono text-foreground">{profile.email}</dd>
                <dt className="font-mono text-muted">Role</dt>
                <dd className={`font-mono text-foreground ${ROLE_COLORS[profile.role] || ROLE_COLORS.USER}`}>
                  {profile.role}
                </dd>
                <dt className="font-mono text-muted">Status</dt>
                <dd className="font-mono text-foreground">{profile.status}</dd>
                <dt className="font-mono text-muted">Credits</dt>
                <dd className="font-mono text-foreground">{profile.credits}</dd>
              </div>
            </dl>

            <h3 className="mt-6 font-display text-lg font-semibold">Grant Credits</h3>
            <form onSubmit={handleGrantCredits} className="flex flex-col sm:flex-row gap-3">
              <input
                type="number"
                min="1"
                max="50"
                value={grantAmount}
                onChange={(e) => setGrantAmount(e.target.value)}
                placeholder="Amount (max 50)"
                disabled={grantStatus === "saving"}
                className="flex-1 rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
              />
              <input
                type="text"
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Reason (required)"
                disabled={grantStatus === "saving"}
                className="flex-1 rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={grantStatus === "saving" || !grantAmount || !grantReason}
                className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
              >
                {grantStatus === "saving" ? "Granting…" : "Grant"}
              </button>
            </form>
            {grantError && (
              <p className="mt-2 text-xs text-error font-mono">{grantError}</p>
            )}
            <p className="mt-2 text-xs text-muted">
              Support credit grants are limited to 50 credits per transaction.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line p-12 text-center text-sm text-muted">
            No user selected. Search for a user to view their profile.
          </div>
        )}

        {/* Generations */}
        {profile && generations.length > 0 ? (
          <div className="lg:col-span-1 rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <h2 className="font-display text-lg font-semibold mb-4">
              Recent Generations
            </h2>
            <table className="min-w-full divide-y divide-line text-xs">
              <thead className="bg-surface-2/60 text-muted font-mono text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2 text-left">ID</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {generations.slice(0, 5).map((g) => (
                  <tr key={g.id} className="hover:bg-surface-2/40">
                    <td className="px-3 py-2 font-mono text-foreground">
                      {g.id.slice(0, 8)}…
                    </td>
                    <td className="px-3 py-2 font-mono text-muted">
                      {g.status}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-foreground">
                      {g.creditsSpent}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {generations.length > 5 && (
              <p className="mt-3 text-xs text-muted text-center">
                Showing 5 of {generations.length} generations
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
