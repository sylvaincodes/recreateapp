"use client"

import { useEffect, useMemo, useState } from "react"
import {
  DEFAULT_PROVIDER_DAILY_CAP_MICROS,
  providerConfigUpdateSchema,
  providerLabel,
  type ProviderConfigResponse,
  type ProviderKey,
} from "@repo/shared"
import { ApiError, api } from "@/lib/api"

const MICROS_PER_USD = 1_000_000

function microsToUsd(micros: number): string {
  return (micros / MICROS_PER_USD).toFixed(2)
}

function usdToMicros(value: string): number {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed < 0) return Number.NaN
  return Math.round(parsed * MICROS_PER_USD)
}

interface RowState {
  config: ProviderConfigResponse
  enabled: boolean
  capUsd: string
  disabledReason: string
}

function toRowState(config: ProviderConfigResponse): RowState {
  return {
    config,
    enabled: config.enabled,
    capUsd: microsToUsd(config.dailySpendCapMicros),
    disabledReason: config.disabledReason ?? "",
  }
}

export function ProvidersManager() {
  const [rows, setRows] = useState<RowState[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState<ProviderKey | null>(null)
  const [toggling, setToggling] = useState<ProviderKey | null>(null)
  const [rowErrors, setRowErrors] = useState<Partial<Record<ProviderKey, string>>>({})
  const [saved, setSaved] = useState<ProviderKey | null>(null)

  useEffect(() => {
    let cancelled = false
    api.admin.providers
      .getAll()
      .then((configs) => {
        if (cancelled) return
        setRows(configs.map(toRowState))
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(
          error instanceof ApiError ? error.message : "Could not load providers.",
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const dirtyRows = useMemo(
    () =>
      rows.filter((row) => {
        const micros = usdToMicros(row.capUsd)
        return (
          row.enabled !== row.config.enabled ||
          micros !== row.config.dailySpendCapMicros ||
          row.disabledReason.trim() !== (row.config.disabledReason ?? "")
        )
      }),
    [rows],
  )

  function updateRow(provider: ProviderKey, patch: Partial<RowState>) {
    setSaved(null)
    setRowErrors((current) => ({ ...current, [provider]: undefined }))
    setRows((current) =>
      current.map((row) =>
        row.config.provider === provider ? { ...row, ...patch } : row,
      ),
    )
  }

  async function toggleEnabled(provider: ProviderKey) {
    if (saving === provider || toggling === provider) return

    const previousRow = rows.find((item) => item.config.provider === provider)
    if (!previousRow) return

    const enabling = !previousRow.enabled
    const parsedCap = usdToMicros(previousRow.capUsd)
    const dailySpendCapMicros =
      enabling && !(parsedCap > 0) ? DEFAULT_PROVIDER_DAILY_CAP_MICROS : parsedCap
    const parsed = providerConfigUpdateSchema.safeParse({
      enabled: enabling,
      dailySpendCapMicros,
      disabledReason: enabling ? null : previousRow.disabledReason.trim() || null,
    })
    if (!parsed.success) {
      setRowErrors((current) => ({
        ...current,
        [provider]:
          parsed.error.issues[0]?.message ?? "Invalid provider settings.",
      }))
      return
    }

    setSaved(null)
    setRowErrors((current) => ({ ...current, [provider]: undefined }))
    setToggling(provider)
    setRows((current) =>
      current.map((item) =>
        item.config.provider === provider ? { ...item, enabled: enabling } : item,
      ),
    )

    try {
      const updated = await api.admin.providers.update(provider, parsed.data)
      setRows((current) =>
        current.map((item) =>
          item.config.provider === provider ? toRowState(updated) : item,
        ),
      )
    } catch (error: unknown) {
      setRows((current) =>
        current.map((item) =>
          item.config.provider === provider ? previousRow : item,
        ),
      )
      setRowErrors((current) => ({
        ...current,
        [provider]:
          error instanceof ApiError ? error.message : "Could not update provider.",
      }))
    } finally {
      setToggling(null)
    }
  }

  async function saveRow(provider: ProviderKey) {
    const row = rows.find((item) => item.config.provider === provider)
    if (!row) return

    const dailySpendCapMicros = usdToMicros(row.capUsd)
    const parsed = providerConfigUpdateSchema.safeParse({
      enabled: row.enabled,
      dailySpendCapMicros,
      disabledReason: row.disabledReason.trim() || null,
    })
    if (!parsed.success) {
      setRowErrors((current) => ({
        ...current,
        [provider]:
          parsed.error.issues[0]?.message ?? "Invalid provider settings.",
      }))
      return
    }

    setSaving(provider)
    try {
      const updated = await api.admin.providers.update(provider, parsed.data)
      setRows((current) =>
        current.map((item) =>
          item.config.provider === provider ? toRowState(updated) : item,
        ),
      )
      setSaved(provider)
    } catch (error: unknown) {
      setRowErrors((current) => ({
        ...current,
        [provider]:
          error instanceof ApiError ? error.message : "Could not save provider.",
      }))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-8 pb-16">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Administration
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Providers
        </h1>
        <p className="mt-2 text-sm text-muted">
          Enable or pause generation providers and cap their daily spend. Changes
          take effect for new generations immediately.
        </p>
      </div>

      {loadError && (
        <p role="alert" className="text-sm text-error">
          {loadError}
        </p>
      )}

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-12 text-center text-sm text-muted">
          Loading providers…
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-surface-2/60 font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-6 py-4">Provider</th>
                <th className="px-6 py-4">Enabled</th>
                <th className="px-6 py-4">Daily cap (USD)</th>
                <th className="px-6 py-4">Today&apos;s spend</th>
                <th className="px-6 py-4">Last disabled reason</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {rows.map((row) => {
                const provider = row.config.provider
                const label = providerLabel(provider)
                const rowDirty = dirtyRows.some(
                  (item) => item.config.provider === provider,
                )
                return (
                  <tr key={provider} className="hover:bg-surface-2/40">
                    <td className="px-6 py-4 font-medium text-foreground">
                      {label}
                      <p className="font-mono text-xs text-faint">{provider}</p>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={row.enabled}
                        aria-label={`Enable ${label}`}
                        disabled={toggling === provider || saving === provider}
                        onClick={() => void toggleEnabled(provider)}
                        className={`relative h-6 w-11 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          row.enabled ? "bg-accent" : "bg-surface-2 border border-line-strong"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-foreground transition-all ${
                            row.enabled ? "left-[22px]" : "left-0.5"
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label={`${label} daily cap`}
                        value={row.capUsd}
                        onChange={(event) =>
                          updateRow(provider, { capUsd: event.target.value })
                        }
                        className="input w-28 font-mono"
                      />
                      <p className="mt-1 font-mono text-[10px] text-faint">
                        {row.config.dailySpendCapMicros.toLocaleString()} micros
                      </p>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground">
                      ${microsToUsd(row.config.spentTodayMicros)}
                    </td>
                    <td className="px-6 py-4">
                      {row.enabled ? (
                        <input
                          type="text"
                          maxLength={500}
                          aria-label={`${label} disabled reason`}
                          placeholder="Reason shown when pausing"
                          value={row.disabledReason}
                          onChange={(event) =>
                            updateRow(provider, {
                              disabledReason: event.target.value,
                            })
                          }
                          className="input w-44 text-xs"
                        />
                      ) : (
                        <span className="text-xs text-muted">
                          {row.config.disabledReason ?? "—"}
                        </span>
                      )}
                      {row.config.disabledAt && (
                        <p className="mt-1 font-mono text-[10px] text-faint">
                          {new Date(row.config.disabledAt).toLocaleString()}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          aria-label={`${row.enabled ? "Disable" : "Enable"} ${label}`}
                          onClick={() => void toggleEnabled(provider)}
                          disabled={toggling === provider || saving === provider}
                          className="rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {toggling === provider
                            ? "Updating…"
                            : row.enabled
                              ? "Disable"
                              : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveRow(provider)}
                          disabled={!rowDirty || saving === provider || toggling === provider}
                          className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-40"
                        >
                          {saving === provider ? "Saving…" : "Save"}
                        </button>
                      </div>
                      {saved === provider && (
                        <p className="mt-1 text-[10px] text-accent">Saved</p>
                      )}
                      {rowErrors[provider] && (
                        <p role="alert" className="mt-1 text-[10px] text-error">
                          {rowErrors[provider]}
                        </p>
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
