"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { ApiError, api } from "@/lib/api"
import type { CreateCreditPackInput, CreditPack } from "@repo/shared"

interface CreditPackFormState {
  name: string
  credits: string
  priceCents: string
}

const EMPTY_FORM: CreditPackFormState = {
  name: "",
  credits: "",
  priceCents: "",
}

export function CreditPacksTable() {
  const [packs, setPacks] = useState<CreditPack[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState<CreditPackFormState>(EMPTY_FORM)

  useEffect(() => {
    let cancelled = false

    api.admin.creditPacks
      .getAll()
      .then((data) => {
        if (!cancelled) setPacks(data)
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : "Failed to load credit packs",
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleChange = (key: keyof CreditPackFormState, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }))
  }

  const resetForm = () => {
    setEditingId(null)
    setFormData(EMPTY_FORM)
    setError(null)
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)

    const existing = packs.find((pack) => pack.id === editingId)
    const dto: CreateCreditPackInput = {
      name: formData.name.trim(),
      credits: Number(formData.credits),
      priceCents: Number(formData.priceCents),
      isActive: existing?.isActive ?? true,
      sortOrder: existing?.sortOrder ?? packs.length,
    }

    try {
      if (editingId) {
        await api.admin.creditPacks.update(editingId, dto)
      } else {
        await api.admin.creditPacks.create(dto)
      }
      const data = await api.admin.creditPacks.getAll()
      setPacks(data)
      resetForm()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save credit pack",
      )
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (pack: CreditPack) => {
    setError(null)
    try {
      const updated = await api.admin.creditPacks.update(pack.id, {
        isActive: !pack.isActive,
      })
      setPacks((prev) =>
        prev.map((item) => (item.id === pack.id ? updated : item)),
      )
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to update credit pack",
      )
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-center gap-2 py-12 text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading credit packs…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Credit Packs
          </h2>
          <p className="mt-1 text-sm text-muted">
            Pre-purchased credit bundles users can buy.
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
              <th className="px-5 py-3 text-left">Pack</th>
              <th className="px-5 py-3 text-right">Credits</th>
              <th className="px-5 py-3 text-right">Price</th>
              <th className="px-5 py-3 text-right">Price per Credit</th>
              <th className="px-5 py-3 text-center">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {packs.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-sm text-muted"
                >
                  No credit packs yet.
                </td>
              </tr>
            ) : (
              packs.map((pack) => (
                <tr
                  key={pack.id}
                  className="transition-colors hover:bg-surface-2/40"
                >
                  <td className="px-5 py-4 font-mono text-xs text-foreground">
                    {pack.name}
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-foreground">
                    {pack.credits}
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-foreground">
                    ${(pack.priceCents / 100).toFixed(2)}
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-muted">
                    ${(pack.priceCents / pack.credits / 100).toFixed(4)}
                  </td>
                  <td className="px-5 py-4 text-center">
                    <span
                      className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
                        pack.isActive
                          ? "bg-green-500/10 text-green-500"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {pack.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(pack.id)
                          setFormData({
                            name: pack.name,
                            credits: String(pack.credits),
                            priceCents: String(pack.priceCents),
                          })
                        }}
                        className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(pack)}
                        className="rounded-full border border-line-strong px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                      >
                        {pack.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <form
        onSubmit={handleSave}
        className="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-4"
      >
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Name
          </span>
          <input
            value={formData.name}
            onChange={(e) => handleChange("name", e.target.value)}
            placeholder="Starter Pack"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Credits
          </span>
          <input
            type="number"
            min="1"
            step="1"
            value={formData.credits}
            onChange={(e) => handleChange("credits", e.target.value)}
            placeholder="500"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Price (cents)
          </span>
          <input
            type="number"
            min="1"
            step="1"
            value={formData.priceCents}
            onChange={(e) => handleChange("priceCents", e.target.value)}
            placeholder="999"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <div className="flex items-end gap-3">
          <button
            type="submit"
            disabled={
              saving ||
              !formData.name.trim() ||
              !formData.credits ||
              !formData.priceCents
            }
            className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
          >
            {saving ? "Saving…" : editingId ? "Update Pack" : "Add Pack"}
          </button>
          <button
            type="button"
            onClick={resetForm}
            className="rounded-full border border-line px-4 py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
