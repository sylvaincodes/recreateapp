"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { ApiError, api } from "@/lib/api"
import type { CreateSubscriptionPlanInput, SubscriptionPlan } from "@repo/shared"

interface PlanFormState {
  name: string
  displayName: string
  priceCents: string
  interval: "MONTH" | "YEAR" | "NONE"
  intervalCount: string
  creditsPerMonth: string
}

const EMPTY_FORM: PlanFormState = {
  name: "",
  displayName: "",
  priceCents: "",
  interval: "MONTH",
  intervalCount: "1",
  creditsPerMonth: "",
}

export function SubscriptionPlansTable() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState<PlanFormState>(EMPTY_FORM)

  useEffect(() => {
    let cancelled = false

    api.admin.subscriptionPlans
      .getAll()
      .then((data) => {
        if (!cancelled) setPlans(data)
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load subscription plans",
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleChange = (key: keyof PlanFormState, value: string) => {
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

    const existing = plans.find((plan) => plan.id === editingId)
    const dto: CreateSubscriptionPlanInput = {
      name: formData.name.trim(),
      displayName: formData.displayName.trim() || formData.name.trim(),
      priceCents: Number(formData.priceCents),
      interval: formData.interval,
      intervalCount: Number(formData.intervalCount),
      creditsPerMonth: Number(formData.creditsPerMonth),
      isActive: existing?.isActive ?? true,
      isPublic: existing?.isPublic ?? true,
      sortOrder: existing?.sortOrder ?? plans.length,
    }

    try {
      if (editingId) {
        await api.admin.subscriptionPlans.update(editingId, dto)
      } else {
        await api.admin.subscriptionPlans.create(dto)
      }
      const data = await api.admin.subscriptionPlans.getAll()
      setPlans(data)
      resetForm()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save plan",
      )
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (plan: SubscriptionPlan) => {
    setError(null)
    try {
      const updated = await api.admin.subscriptionPlans.update(plan.id, {
        isActive: !plan.isActive,
      })
      setPlans((prev) =>
        prev.map((item) => (item.id === plan.id ? updated : item)),
      )
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update plan",
      )
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6">
        <div className="flex items-center justify-center gap-2 py-12 text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading subscription plans…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
            Subscription Plans
          </h2>
          <p className="mt-1 text-sm text-muted">
            Configure subscription plans and their credit allocations.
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
              <th className="px-5 py-3 text-left">Plan</th>
              <th className="px-5 py-3 text-right">Credits / Month</th>
              <th className="px-5 py-3 text-right">Price</th>
              <th className="px-5 py-3 text-right">Interval</th>
              <th className="px-5 py-3 text-center">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {plans.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-sm text-muted"
                >
                  No subscription plans yet.
                </td>
              </tr>
            ) : (
              plans.map((plan) => (
                <tr
                  key={plan.id}
                  className="transition-colors hover:bg-surface-2/40"
                >
                  <td className="px-5 py-4">
                    <p className="font-mono text-xs text-foreground">
                      {plan.displayName}
                    </p>
                    <p className="font-mono text-[10px] text-faint">
                      {plan.name}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-foreground">
                    {plan.creditsPerMonth}
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-foreground">
                    ${(plan.priceCents / 100).toFixed(2)}
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-xs text-muted">
                    {plan.interval === "NONE"
                      ? "one-time"
                      : `${plan.intervalCount} ${plan.interval.toLowerCase()}`}
                  </td>
                  <td className="px-5 py-4 text-center">
                    <span
                      className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
                        plan.isActive
                          ? "bg-green-500/10 text-green-500"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {plan.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(plan.id)
                          setFormData({
                            name: plan.name,
                            displayName: plan.displayName,
                            priceCents: String(plan.priceCents),
                            interval: plan.interval as PlanFormState["interval"],
                            intervalCount: String(plan.intervalCount),
                            creditsPerMonth: String(plan.creditsPerMonth),
                          })
                        }}
                        className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(plan)}
                        className="rounded-full border border-line-strong px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                      >
                        {plan.isActive ? "Deactivate" : "Activate"}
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
        className="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-3 lg:grid-cols-6"
      >
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Name
          </span>
          <input
            value={formData.name}
            onChange={(e) => handleChange("name", e.target.value)}
            placeholder="pro"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Display name
          </span>
          <input
            value={formData.displayName}
            onChange={(e) => handleChange("displayName", e.target.value)}
            placeholder="Pro"
            className="input text-sm text-foreground"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Price (cents)
          </span>
          <input
            type="number"
            min="0"
            step="1"
            value={formData.priceCents}
            onChange={(e) => handleChange("priceCents", e.target.value)}
            placeholder="1900"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Credits / month
          </span>
          <input
            type="number"
            min="0"
            step="1"
            value={formData.creditsPerMonth}
            onChange={(e) => handleChange("creditsPerMonth", e.target.value)}
            placeholder="2000"
            className="input text-sm text-foreground"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Interval
          </span>
          <select
            value={formData.interval}
            onChange={(e) => handleChange("interval", e.target.value)}
            className="input text-sm text-foreground"
          >
            <option value="MONTH">Month</option>
            <option value="YEAR">Year</option>
            <option value="NONE">One-time</option>
          </select>
        </label>
        <div className="flex items-end gap-3">
          <label className="flex w-20 flex-col gap-1.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Count
            </span>
            <input
              type="number"
              min="1"
              step="1"
              value={formData.intervalCount}
              onChange={(e) => handleChange("intervalCount", e.target.value)}
              className="input text-sm text-foreground"
            />
          </label>
          <button
            type="submit"
            disabled={
              saving ||
              !formData.name.trim() ||
              !formData.priceCents ||
              !formData.creditsPerMonth
            }
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
          >
            {saving ? "Saving…" : editingId ? "Update" : "Create"}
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
