"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { ApiError, api } from "@/lib/api"
import type {
  CreatePricingSettingsInput,
  PlatformPricingSettings,
} from "@repo/shared"

interface PricingFormState {
  creditsPerUsd: number
  defaultMarkupPercent: number
}

const DEFAULT_FORM: PricingFormState = {
  creditsPerUsd: 100,
  defaultMarkupPercent: 30,
}

export function PricingSettingsEditor() {
  const [settings, setSettings] = useState<PlatformPricingSettings | null>(null)
  const [adminId, setAdminId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [formData, setFormData] = useState<PricingFormState>(DEFAULT_FORM)

  useEffect(() => {
    let cancelled = false

    Promise.all([api.admin.pricingSettings.getCurrent(), api.admin.me()])
      .then(([data, me]) => {
        if (cancelled) return
        setAdminId(me.id)
        if (data) {
          setSettings(data)
          setFormData({
            creditsPerUsd: data.creditsPerUsd,
            defaultMarkupPercent: data.defaultMarkupPercent,
          })
        }
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load pricing settings",
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleChange = (
    key: keyof PricingFormState,
    value: string,
  ) => {
    setFormData((prev) => ({ ...prev, [key]: Number(value) }))
  }

  const resetForm = () => {
    setFormData(
      settings
        ? {
            creditsPerUsd: settings.creditsPerUsd,
            defaultMarkupPercent: settings.defaultMarkupPercent,
          }
        : DEFAULT_FORM,
    )
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adminId) {
      setError("Could not determine the current admin account.")
      return
    }

    setSaving(true)
    setError(null)
    setSaved(false)

    try {
      const dto: CreatePricingSettingsInput = {
        creditsPerUsd: formData.creditsPerUsd,
        defaultMarkupPercent: formData.defaultMarkupPercent,
        effectiveFrom: new Date().toISOString(),
        createdBy: adminId,
      }

      const created = await api.admin.pricingSettings.create(dto)
      setSettings(created)
      setFormData({
        creditsPerUsd: created.creditsPerUsd,
        defaultMarkupPercent: created.defaultMarkupPercent,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save pricing settings",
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
          <span>Loading pricing settings…</span>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-line bg-surface p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Pricing Settings
          </h2>
          <p className="mt-1 text-sm text-muted">
            Configure credit pricing parameters used across the platform.
            Saving creates a new version effective immediately.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="font-mono text-xs uppercase tracking-wider text-muted">
            Credits per USD
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              min="1"
              step="1"
              value={formData.creditsPerUsd}
              onChange={(e) => handleChange("creditsPerUsd", e.target.value)}
              className="input text-xs font-mono text-foreground"
              placeholder="100"
            />
            <span className="text-xs text-faint">credits per $1</span>
          </div>
          <p className="mt-2 text-xs text-faint">
            How many credits users receive per dollar spent.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="font-mono text-xs uppercase tracking-wider text-muted">
            Default Markup Percentage
          </p>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="1000"
              step="1"
              value={formData.defaultMarkupPercent}
              onChange={(e) =>
                handleChange("defaultMarkupPercent", e.target.value)
              }
              className="input text-xs font-mono text-foreground"
              placeholder="30"
            />
            <span className="text-xs text-faint">%</span>
          </div>
          <p className="mt-2 text-xs text-faint">
            Percentage added to provider cost to calculate customer price.
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <div className="text-xs text-muted">
          {settings
            ? `Effective since ${new Date(settings.effectiveFrom).toLocaleString()}`
            : "No pricing settings configured yet."}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={resetForm}
            className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted transition-colors hover:text-foreground"
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>

      {saved && (
        <div className="mt-4 rounded-lg border border-green-500/40 bg-green-500/10 p-4">
          <p className="text-sm text-green-600">Settings saved successfully.</p>
        </div>
      )}
    </form>
  )
}
