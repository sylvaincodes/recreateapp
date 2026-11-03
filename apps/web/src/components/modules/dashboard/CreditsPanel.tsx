"use client"

import { api } from "@/lib/api"
import { Coins } from "lucide-react"
import { useEffect, useState } from "react"

type Plan = {
  id: string
  name: string
  priceCents: number
  interval: string
  creditsPerMonth: number
  features: string[]
}

type CreditPack = {
  id: string
  name: string
  credits: number
  priceCents: number
}

export function CreditsPanel({ balance }: { balance: number }) {
  const [plans, setPlans] = useState<Plan[]>([])
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>([])
  const [subscription, setSubscription] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      api.admin.templates.getAll().catch(() => []),
      api.admin.templates.pricingPreview({
        modelId: "",
        accessLevel: "FREE",
        settings: { duration: 10 },
      }).catch(() => null),
    ]).then(() => {})

    // Load subscription plans
    api.admin.templates
      .getAll()
      .then(() => {})
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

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
                {balance}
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
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
            How credits work
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-muted">
            <li className="flex gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              Each template shows its credit cost before you generate.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              Credits are reserved while a video is processing.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              Failed renders return the reserved credits automatically.
            </li>
          </ul>
        </div>
      </div>

      <section>
        <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
          Subscription Plans
        </h2>
        <p className="mt-1 text-sm text-muted">
          Choose a plan to get monthly credits and access to all templates.
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {[
            {
              id: "free",
              name: "Free",
              price: "$0",
              cadence: "/mo",
              creditsPerMonth: 0,
              features: [
                "1 generation per day",
                "Access to free templates",
                "Standard processing queue",
                "Watermarked exports",
              ],
              current: true,
            },
            {
              id: "pro-monthly",
              name: "Pro Monthly",
              price: "$9.99",
              cadence: "/mo",
              creditsPerMonth: 800,
              features: [
                "800 credits per month",
                "All templates & models",
                "Priority generation queue",
                "Watermark-free exports",
                "Commercial usage rights",
                "Additional credits available",
              ],
              current: false,
              highlight: true,
            },
            {
              id: "pro-yearly",
              name: "Pro Yearly",
              price: "$99",
              cadence: "/yr",
              creditsPerMonth: 800,
              features: [
                "All Pro Monthly benefits",
                "~17% savings vs monthly",
                "800 credits granted monthly",
                "Priority support",
              ],
              current: false,
              highlight: false,
            },
          ].map((plan) => (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl border p-6 ${
                plan.highlight
                  ? "border-accent/40 bg-surface shadow-[0_0_0_1px_rgba(184,255,46,0.15)]"
                  : "border-line bg-surface"
              }`}
            >
              {plan.current && (
                <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
                  Current plan
                </span>
              )}

              <h3 className="font-display text-base font-semibold tracking-tight text-foreground">
                {plan.name}
              </h3>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-3xl font-semibold tracking-tight text-foreground">
                  {plan.price}
                </span>
                <span className="text-sm text-faint">{plan.cadence}</span>
              </div>

              <ul className="mt-5 flex flex-1 flex-col gap-2.5 text-sm text-muted">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={plan.current}
                className={`mt-6 inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                  plan.highlight
                    ? "bg-accent text-black/80 hover:bg-accent/80"
                    : "border border-line-strong text-muted hover:bg-accent/10 hover:text-foreground"
                }`}
              >
                {plan.current ? "Current plan" : "Subscribe"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
            Credit Packs
          </h2>
          <p className="text-xs text-muted">Buy credits anytime</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { name: "100 Credits", credits: 100, priceCents: 100 },
            { name: "500 Credits", credits: 500, priceCents: 500 },
            { name: "1,000 Credits", credits: 1000, priceCents: 1000 },
            { name: "2,500 Credits", credits: 2500, priceCents: 2500 },
            { name: "5,000 Credits", credits: 5000, priceCents: 5000 },
          ].map((pack) => (
            <div
              key={pack.name}
              className="rounded-xl border border-line bg-surface p-4 flex flex-col items-center"
            >
              <p className="text-xs text-muted">{pack.name}</p>
<p className="font-display text-sm font-semibold text-foreground">
                    {(pack.priceCents / 100).toFixed(2)}
              </p>
              <button
                type="button"
                className="mt-3 inline-flex items-center justify-center rounded-full border border-accent/40 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/10 hover:text-black transition-colors"
                onClick={() => {
                  console.log("Purchase pack:", pack.name)}}
              >
                Buy
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
