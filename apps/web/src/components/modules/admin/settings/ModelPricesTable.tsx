"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { ApiError, api } from "@/lib/api"
import type { ModelPrice, ProviderModel } from "@repo/shared"

const MICROS_PER_USD = 1_000_000

function microsToUsd(micros: number): string {
  return (micros / MICROS_PER_USD).toFixed(4)
}

function formatDate(value: string | Date): string {
  return new Date(value).toLocaleDateString()
}

export function ModelPricesTable() {
  const [models, setModels] = useState<ProviderModel[]>([])
  const [prices, setPrices] = useState<ModelPrice[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [priceUsd, setPriceUsd] = useState("")

  useEffect(() => {
    let cancelled = false

    Promise.all([api.admin.models.getAll(), api.admin.prices.getAll()])
      .then(([modelData, priceData]) => {
        if (cancelled) return
        setModels(modelData)
        setPrices(priceData)
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : "Failed to load model prices",
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const modelsById = new Map(models.map((model) => [model.id, model]))

  const startEditing = (price: ModelPrice) => {
    setEditingId(price.id)
    setPriceUsd(microsToUsd(price.pricePerUnitMicros))
    setError(null)
  }

  const cancelEditing = () => {
    setEditingId(null)
    setPriceUsd("")
  }

  const handleSave = async (id: string) => {
    const usd = Number(priceUsd)
    if (!Number.isFinite(usd) || usd < 0) {
      setError("Enter a valid non-negative price.")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const updated = await api.admin.prices.update(id, {
        pricePerUnitMicros: Math.round(usd * MICROS_PER_USD),
      })
      setPrices((prev) =>
        prev.map((price) => (price.id === id ? updated : price)),
      )
      cancelEditing()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update price",
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-center gap-2 py-12 text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading model prices…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Model Prices
          </h2>
          <p className="mt-1 text-sm text-muted">
            Review provider model pricing variants. Use Models to add or manage
            pricing configurations.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full divide-y divide-line text-sm">
          <thead className="bg-surface-2/60 font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-5 py-3 text-left">Model</th>
              <th className="px-5 py-3 text-left">Variant</th>
              <th className="px-5 py-3 text-left">Type</th>
              <th className="px-5 py-3 text-left">Basis</th>
              <th className="px-5 py-3 text-left">Resolution</th>
              <th className="px-5 py-3 text-right">Price (USD)</th>
              <th className="px-5 py-3 text-right">Effective From</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {prices.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-5 py-8 text-center text-sm text-muted"
                >
                  No model prices configured yet.
                </td>
              </tr>
            ) : (
              prices.map((price) => {
                const model = modelsById.get(price.modelId)
                const isEditing = editingId === price.id
                return (
                  <tr
                    key={price.id}
                    className="transition-colors hover:bg-surface-2/40"
                  >
                    <td className="px-5 py-4">
                      <p className="font-mono text-xs text-foreground">
                        {model?.displayName ?? price.modelId}
                      </p>
                      <p className="font-mono text-[10px] text-faint">
                        {model?.providerKey ?? "unknown"}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {price.variantKey}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {price.pricingType}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {price.billingBasis}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted">
                      {price.resolution ?? "any"}
                      {price.audio ? " · audio" : ""}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs text-foreground">
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          step="0.0001"
                          value={priceUsd}
                          onChange={(e) => setPriceUsd(e.target.value)}
                          className="input text-right text-xs font-mono text-foreground"
                        />
                      ) : (
                        `$${microsToUsd(price.pricePerUnitMicros)}`
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs text-muted">
                      {formatDate(price.effectiveFrom)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleSave(price.id)}
                            disabled={saving}
                            className="rounded-full border border-accent/40 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
                          >
                            {saving ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditing(price)}
                          className="rounded-full border border-line px-4 py-2 text-xs font-medium text-muted transition-colors hover:text-foreground"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
