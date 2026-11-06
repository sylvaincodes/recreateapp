"use client"

import { useCallback, useEffect, useState } from "react"
import type {
  CreditPack,
  SubscriptionPlan,
  UserSubscription,
} from "@repo/shared"
import {
  Check,
  Coins,
  CreditCard,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react"
import { ApiError, api } from "@/lib/api"
import { formatDate } from "./utils"

type CheckoutBanner = "success" | "canceled" | null

type PendingAction =
  | { kind: "checkout"; id: string }
  | { kind: "portal" }
  | null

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

function subscriptionStatusLabel(subscription: UserSubscription) {
  switch (subscription.status) {
    case "ACTIVE":
      return subscription.cancelAtPeriodEnd ? "Cancels soon" : "Active"
    case "PAST_DUE":
      return "Payment due"
    case "PAUSED":
      return "Paused"
    case "CANCELED":
      return "Canceled"
    default:
      return subscription.status
  }
}

export function CreditsPanel({ balance }: { balance: number }) {
  const [credits, setCredits] = useState(balance)
  const [subscription, setSubscription] = useState<UserSubscription | null>(null)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [packs, setPacks] = useState<CreditPack[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<CheckoutBanner>(null)
  const [pending, setPending] = useState<PendingAction>(null)

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true)

    const [balanceResult, subscriptionResult, plansResult, packsResult] =
      await Promise.allSettled([
        api.credits.getBalance(),
        api.subscription.get(),
        api.plans.getAll(),
        api.creditPacks.getAll(),
      ])

    if (balanceResult.status === "fulfilled") {
      setCredits(balanceResult.value?.balance ?? 0)
    }

    if (subscriptionResult.status === "fulfilled") {
      setSubscription(subscriptionResult.value ?? null)
    } else if (
      subscriptionResult.reason instanceof ApiError &&
      subscriptionResult.reason.status === 403
    ) {
      setSubscription(null)
    }

    if (plansResult.status === "fulfilled") {
      setPlans(plansResult.value ?? [])
    }

    if (packsResult.status === "fulfilled") {
      setPacks(packsResult.value ?? [])
    }

    if (plansResult.status === "rejected" || packsResult.status === "rejected") {
      setError(
        getErrorMessage(
          plansResult.status === "rejected"
            ? plansResult.reason
            : packsResult.status === "rejected"
              ? packsResult.reason
              : null,
          "Failed to load billing options",
        ),
      )
    }

    if (showSpinner) setRefreshing(false)
  }, [])

  useEffect(() => {
    let cancelled = false

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search)
      const checkout = params.get("checkout")
      if (checkout === "success" || checkout === "canceled") {
        setBanner(checkout)
        window.history.replaceState({}, "", "/dashboard/credits")
      }
    }, 0)

    void (async () => {
      await loadData()
      if (!cancelled) setLoading(false)
    })()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [loadData])

  const startCheckout = async (input: {
    type: "subscription" | "credit-pack"
    planId?: string
    creditPackId?: string
  }) => {
    const id = input.planId ?? input.creditPackId ?? ""
    setPending({ kind: "checkout", id })
    setError(null)

    try {
      const session = await api.billing.checkout(input)
      if (!session?.sessionUrl) {
        throw new Error("Checkout session did not include a payment URL")
      }
      window.location.assign(session.sessionUrl)
    } catch (err) {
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
  const currentPlanId =
    activeSubscription?.planId ??
    plans.find((plan) => plan.priceCents <= 0)?.id ??
    null
  const currentPlan = plans.find((plan) => plan.id === currentPlanId) ?? null

  return (
    <div className="space-y-8">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Billing
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Credits
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Credits power every generation. Your balance is reserved when a render
          starts and settled when it finishes.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-2xl border p-4 text-sm ${
            banner === "success"
              ? "border-accent/40 bg-accent/10 text-accent"
              : "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
          }`}
        >
          {banner === "success"
            ? "Checkout complete. Your credits and subscription will update as soon as the payment is confirmed."
            : "Checkout was canceled. You have not been charged."}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-accent/30 bg-surface p-7">
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(184,255,46,0.18),transparent)]"
            aria-hidden="true"
          />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">
                Available balance
              </p>
              <p className="mt-3 font-display text-5xl font-bold tracking-tight text-foreground">
                {credits.toLocaleString()}
              </p>
              <p className="mt-1 text-sm text-muted">credits</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
              <Coins className="h-6 w-6" />
            </div>
          </div>
          <p className="relative mt-6 border-t border-line pt-4 text-xs text-faint">
            Credit purchases and monthly plan billing are available below.
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">
                Current plan
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground">
                {activeSubscription
                  ? activeSubscription.plan
                    ? planName(activeSubscription.plan)
                    : "Paid plan"
                  : currentPlan
                    ? planName(currentPlan)
                    : "Free"}
              </h2>
            </div>
            {activeSubscription && (
              <span
                className={`rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] ${
                  activeSubscription.status === "ACTIVE"
                    ? "border-accent/30 bg-accent/10 text-accent"
                    : "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
                }`}
              >
                {subscriptionStatusLabel(activeSubscription)}
              </span>
            )}
          </div>

          {activeSubscription ? (
            <div className="mt-5 space-y-3 text-sm text-muted">
              <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                <span>
                  {activeSubscription.cancelAtPeriodEnd ? "Ends" : "Renews"}
                </span>
                <span className="font-medium text-foreground">
                  {formatDate(activeSubscription.currentPeriodEnd)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                <span>Credits this period</span>
                <span className="font-medium text-foreground">
                  {activeSubscription.creditsUsedThisPeriod.toLocaleString()} /{" "}
                  {activeSubscription.creditsGrantedThisPeriod.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={openPortal}
                disabled={pending?.kind === "portal"}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full border border-line-strong px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-accent/50 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending?.kind === "portal" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                Manage billing
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-3 text-sm text-muted">
              <p>
                You are on the free plan. Subscribe to unlock monthly credits,
                premium models, and watermark-free exports.
              </p>
              <button
                type="button"
                onClick={() => void loadData(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 text-xs font-semibold text-accent transition-colors hover:text-accent/80 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                Refresh billing status
              </button>
            </div>
          )}
        </div>
      </div>

      <section>
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
              Subscription Plans
            </h2>
            <p className="mt-1 text-sm text-muted">
              Choose a plan to get monthly credits and access to all templates.
            </p>
          </div>
          {hasSubscription && (
            <button
              type="button"
              onClick={openPortal}
              disabled={pending?.kind === "portal"}
              className="hidden text-xs font-semibold text-accent transition-colors hover:text-accent/80 disabled:opacity-60 sm:inline-flex"
            >
              Change plan
            </button>
          )}
        </div>

        {loading ? (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface py-16 text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading plans...</span>
          </div>
        ) : plans.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
            No subscription plans are available right now.
          </div>
        ) : (
          <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = plan.id === currentPlanId
              const isPaid = plan.priceCents > 0
              const isHighlighted = isPaid && !hasSubscription
              const features = planFeatures(plan)
              const isPending =
                pending?.kind === "checkout" && pending.id === plan.id
              const disabled =
                isCurrent ||
                (!isPaid && !hasSubscription) ||
                pending !== null

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-2xl border p-6 ${
                    isHighlighted
                      ? "border-accent/40 bg-surface shadow-[0_0_0_1px_rgba(184,255,46,0.15)]"
                      : "border-line bg-surface"
                  }`}
                >
                  {isHighlighted && (
                    <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
                      <Sparkles className="h-3 w-3" />
                      Most popular
                    </span>
                  )}
                  {isCurrent && (
                    <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
                      Current plan
                    </span>
                  )}

                  <h3 className="font-display text-base font-semibold tracking-tight text-foreground">
                    {planName(plan)}
                  </h3>
                  {plan.description && (
                    <p className="mt-1 text-xs text-muted">{plan.description}</p>
                  )}

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-semibold tracking-tight text-foreground">
                      {formatPrice(plan.priceCents, plan.interval)}
                    </span>
                    {plan.priceCents > 0 && (
                      <span className="text-sm text-faint">
                        per {plan.interval === "YEAR" ? "year" : "month"}
                      </span>
                    )}
                  </div>

                  <ul className="mt-5 flex flex-1 flex-col gap-2.5 text-sm text-muted">
                    {features.map((feature) => (
                      <li key={feature} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (isCurrent) return
                      if (hasSubscription) {
                        void openPortal()
                        return
                      }
                      void startCheckout({
                        type: "subscription",
                        planId: plan.id,
                      })
                    }}
                    className={`mt-6 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      isHighlighted
                        ? "bg-accent text-black/80 hover:bg-accent/80"
                        : "border border-line-strong text-muted hover:bg-accent/10 hover:text-foreground"
                    }`}
                  >
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {isCurrent
                      ? "Current plan"
                      : hasSubscription
                        ? "Manage plan"
                        : isPaid
                          ? "Subscribe"
                          : "Free plan"}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
            Credit Packs
          </h2>
          <p className="text-xs text-muted">Buy credits anytime</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading credit packs...</span>
          </div>
        ) : packs.length === 0 ? (
          <p className="py-6 text-sm text-muted">
            No credit packs are available right now.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {packs.map((pack) => {
              const isPending =
                pending?.kind === "checkout" && pending.id === pack.id
              return (
                <div
                  key={pack.id}
                  className="flex flex-col rounded-xl border border-line bg-base-soft p-4"
                >
                  <p className="text-xs text-muted">{pack.name}</p>
                  <p className="mt-1 font-display text-lg font-semibold text-foreground">
                    {formatPrice(pack.priceCents)}
                  </p>
                  <p className="mt-0.5 text-xs text-faint">
                    {pack.credits.toLocaleString()} credits
                  </p>
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() =>
                      void startCheckout({
                        type: "credit-pack",
                        creditPackId: pack.id,
                      })
                    }
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-black disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Buy
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
