"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Loader2, Sparkles } from "lucide-react"
import type { SubscriptionPlan, UserSubscription } from "@repo/shared"
import { ApiError, api } from "@/lib/api"

type Pending = { kind: "checkout"; id: string } | { kind: "portal" } | null

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function formatPrice(priceCents: number, interval?: string) {
  if (priceCents <= 0) return "$0"
  const amount = priceCents / 100
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString()
    : amount.toFixed(2)
  const normalized = interval?.toUpperCase()
  const cadence =
    normalized === "YEAR" ? "/yr" : normalized === "MONTH" ? "/mo" : ""
  return `$${formatted}${cadence}`
}

function parseFeatures(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string")
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string")
      }
    } catch {
      return []
    }
  }
  return []
}

function planFeatures(plan: SubscriptionPlan) {
  const features = parseFeatures(plan.features)
  if (features.length > 0) return features
  if (plan.priceCents <= 0) {
    return [
      "1 free generation per day",
      "Access to selected free templates",
      "Standard processing queue",
      "Watermarked exports",
    ]
  }
  return [
    `${plan.creditsPerMonth.toLocaleString()} credits per month`,
    "Access to all templates and models",
    "Priority generation queue",
    "Watermark-free exports",
  ]
}

function planName(plan: SubscriptionPlan) {
  return plan.displayName || plan.name
}

export function Pricing() {
  const router = useRouter()
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [subscription, setSubscription] = useState<UserSubscription | null>(null)
  const [authed, setAuthed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)

  const loadData = useCallback(async () => {
    const [subscriptionResult, plansResult] = await Promise.allSettled([
      api.subscription.get(),
      api.plans.getAll(),
    ])

    if (subscriptionResult.status === "fulfilled") {
      setSubscription(subscriptionResult.value ?? null)
      setAuthed(true)
    } else if (
      subscriptionResult.reason instanceof ApiError &&
      subscriptionResult.reason.status === 403
    ) {
      setSubscription(null)
      setAuthed(true)
    } else {
      setSubscription(null)
      setAuthed(false)
    }

    if (plansResult.status === "fulfilled") {
      setPlans(plansResult.value ?? [])
    } else {
      setPlans([])
      setError(
        getErrorMessage(plansResult.reason, "Failed to load pricing plans"),
      )
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await loadData()
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [loadData])

  const startCheckout = async (planId: string) => {
    setPending({ kind: "checkout", id: planId })
    setError(null)

    try {
      const session = await api.billing.checkout({
        type: "subscription",
        planId,
      })
      if (!session?.sessionUrl) {
        throw new Error("Checkout session did not include a payment URL")
      }
      window.location.assign(session.sessionUrl)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push("/auth/signin?next=/dashboard/credits")
        return
      }
      setError(getErrorMessage(err, "Could not start checkout"))
      setPending(null)
    }
  }

  const openPortal = async () => {
    setPending({ kind: "portal" })
    setError(null)

    try {
      const session = await api.billing.portal()
      if (!session?.portalUrl) {
        throw new Error("Billing portal did not include a URL")
      }
      window.location.assign(session.portalUrl)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push("/auth/signin?next=/dashboard/credits")
        return
      }
      setError(getErrorMessage(err, "Could not open billing portal"))
      setPending(null)
    }
  }

  const activeSubscription =
    subscription &&
    (subscription.status === "ACTIVE" || subscription.status === "PAST_DUE")
      ? subscription
      : null
  const hasSubscription = Boolean(activeSubscription)
  const currentPlanId = hasSubscription
    ? activeSubscription?.planId ?? null
    : authed
      ? plans.find((plan) => plan.priceCents <= 0)?.id ?? null
      : null

  return (
    <div className="mx-auto mt-14 grid max-w-5xl gap-6 md:grid-cols-3">
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface py-16 text-muted md:col-span-3">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading plans...</span>
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted md:col-span-3">
          No subscription plans are available right now.
        </div>
      ) : (
        plans.map((plan) => {
          const isCurrent = plan.id === currentPlanId
          const isPaid = plan.priceCents > 0
          const isHighlighted = isPaid && !hasSubscription
          const features = planFeatures(plan)
          const isPending =
            pending?.kind === "checkout" && pending.id === plan.id
          const isPortalPending = pending?.kind === "portal"
          const disabled = isCurrent || pending !== null

          const handleClick = () => {
            if (isCurrent) return
            if (hasSubscription) {
              void openPortal()
              return
            }
            if (isPaid) {
              void startCheckout(plan.id)
              return
            }
            router.push("/auth/signup?next=/dashboard")
          }

          return (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border p-7 ${
                isHighlighted
                  ? "border-accent/50 bg-surface shadow-[0_0_0_1px_rgba(184,255,46,0.25),0_40px_120px_-50px_rgba(184,255,46,0.4)]"
                  : "border-line bg-surface"
              }`}
            >
              {isHighlighted && (
                <span className="absolute -top-3 left-7 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
                  <Sparkles className="h-3 w-3" />
                  Most popular
                </span>
              )}
              {isCurrent && (
                <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
                  Current plan
                </span>
              )}

              <h3 className="font-display text-lg font-semibold tracking-tight text-foreground">
                {planName(plan)}
              </h3>
              {plan.description && (
                <p className="mt-1 text-xs text-muted">{plan.description}</p>
              )}

              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-display text-4xl font-semibold tracking-tight text-foreground">
                  {formatPrice(plan.priceCents, plan.interval)}
                </span>
                {isPaid && (
                  <span className="text-sm text-faint">
                    per {plan.interval === "YEAR" ? "year" : "month"}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={handleClick}
                className={`mt-6 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  isHighlighted
                    ? "bg-accent text-black/80 hover:bg-accent/80"
                    : "border border-line-strong text-muted hover:bg-accent/10 hover:text-foreground"
                }`}
              >
                {(isPending || isPortalPending) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {isCurrent
                  ? "Current plan"
                  : hasSubscription
                    ? "Manage plan"
                    : isPaid
                      ? "Subscribe"
                      : "Get started"}
              </button>

              <ul className="mt-6 flex flex-1 flex-col gap-3 text-sm text-muted">
                {features.map((feature) => (
                  <li key={feature} className="flex gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })
      )}
      {error && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 md:col-span-3">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
    </div>
  )
}
