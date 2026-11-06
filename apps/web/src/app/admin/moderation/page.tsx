"use client"

import { ApiError, api } from "@/lib/api"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { AccountsTable } from "@/components/modules/admin"

type PageStatus = "loading" | "ready" | "error"

interface Report {
  id: string
  storageKey: string
  kind: string
  mimeType: string
  size: number
  moderationStatus: string
  createdAt: string
  owner: string
  reportedAt: string
}

const DEFAULT_REPORTS: Report[] = []

export default function ModerationPage() {
  const router = useRouter()
  const [reports, setReports] = useState<Report[]>(DEFAULT_REPORTS)
  const [status, setStatus] = useState<PageStatus>("loading")
  const [retryKey, setRetryKey] = useState(0)
  const [confirming, setConfirming] = useState<{
    assetId: string
    action: "hide" | "restore"
  } | null>(null)

  const fetchReports = useCallback(async () => {
    const data = await api.moderation.reports()
    if (data) {
      setReports(data)
    }
    setStatus("ready")
  }, [retryKey])

  useEffect(() => {
    let cancelled = false

    fetchReports().catch((error) => {
      if (cancelled) return
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/admin/login")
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
  }, [fetchReports, router])

  if (status === "loading") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-12 text-center">
        <p className="font-display text-sm text-muted">Loading moderation queue…</p>
      </div>
    )
  }

  if (status === "error") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="font-display text-lg font-semibold text-foreground">
          Could not load moderation queue
        </h1>
        <p className="mt-2 text-sm text-muted">
          Check that the API is running, then try again.
        </p>
        <button
          onClick={() => {
            setStatus("loading")
            setRetryKey((key) => key + 1)
          }}
          className="mt-5 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Retry
        </button>
      </div>
    )
  }

  const handleHide = async (assetId: string, reason?: string) => {
    setConfirming({ assetId, action: "hide" })
    try {
      await api.moderation.hideContent(assetId, reason)
      setReports((prev) =>
        prev.map((r) => (r.id === assetId ? { ...r, moderationStatus: "REJECTED" } : r))
      )
    } catch (err: unknown) {
      if (err instanceof Error) {
        alert(err.message)
      } else {
        alert("Failed to hide content")
      }
    } finally {
      setConfirming(null)
    }
  }

  const handleRestore = async (assetId: string, reason?: string) => {
    setConfirming({ assetId, action: "restore" })
    try {
      await api.moderation.restoreUser(assetId, reason)
      setReports((prev) =>
        prev.map((r) => (r.id === assetId ? { ...r, moderationStatus: "PENDING" } : r))
      )
    } catch (err: unknown) {
      if (err instanceof Error) {
        alert(err.message)
      } else {
        alert("Failed to restore content")
      }
    } finally {
      setConfirming(null)
    }
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Moderation
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Content Review
          </h1>
          <p className="mt-2 text-sm text-muted">
            Review and act on content awaiting moderation.
          </p>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-12 text-center text-sm text-muted">
          No content pending moderation review.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-surface-2/60 text-muted font-mono text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">Asset</th>
                <th className="px-6 py-4">Type</th>
                <th className="px-6 py-4">Size</th>
                <th className="px-6 py-4">Owner</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {reports.map((r) => {
                const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "-"
                const isPending = r.moderationStatus === "PENDING"

                return (
                  <tr key={r.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-medium text-foreground">{r.storageKey}</p>
                      <p className="font-mono text-xs text-faint">{r.mimeType}</p>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground">
                      {r.kind}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground">
                      {(r.size / 1024).toFixed(1)} KB
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground">
                      {r.owner}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          isPending
                            ? "bg-orange/15 text-orange border border-orange/30"
                            : "bg-surface-2 text-muted border border-line-strong"
                        }`}
                      >
                        {r.moderationStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {confirming?.assetId === r.id ? (
                        <div className="flex gap-1">
                          <button
                            disabled
                            className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-semibold text-black opacity-50"
                          >
                            {confirming.action === "hide" ? "Hiding…" : "Restoring…"}
                          </button>
                        </div>
                      ) : isPending ? (
                        <div className="flex gap-1">
                          <button
                            onClick={() => void handleHide(r.id, undefined)}
                            className="rounded-full bg-error px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-error-dim"
                          >
                            Hide
                          </button>
                          <button
                            onClick={() => void handleRestore(r.id, undefined)}
                            className="rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-muted hover:bg-surface-2"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">No action</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
