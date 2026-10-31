"use client"

import { Coins, ReceiptText } from "lucide-react"
import { EmptyState } from "./EmptyState"

const plans = [
  {
    id: "free",
    name: "Recreate Free",
    price: "$0",
    cadence: "forever",
    features: [
      "Access to curated AI templates",
      "Limited daily generations",
      "Community remixes",
    ],
    current: true,
  },
  {
    id: "pro",
    name: "Recreate Pro",
    price: "$9",
    cadence: "/mo",
    features: [
      "Unlimited AI generations",
      "Priority generation queue",
      "Full-resolution export",
      "Commercial license",
    ],
    current: false,
    highlight: true,
  },
  {
    id: "pro-yearly",
    name: "Recreate Pro Yearly",
    price: "$99",
    cadence: "/yr",
    features: [
      "Everything in Pro",
      "Save on multi-month billing",
      "Early access to new models",
    ],
    current: false,
    highlight: false,
  },
]

export function CreditsPanel({ balance }: { balance: number }) {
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
            Credit purchases and monthly plan billing are not enabled yet.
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
          Plans
        </h2>
        <p className="mt-1 text-sm text-muted">
          Upgrade options will be available here once billing is connected.
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {plans.map((plan) => (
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

              <ul className="mt-5 flex flex-1 flex-col gap-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-sm text-muted">
                    <svg
                      viewBox="0 0 16 16"
                      className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3.5 8.5l3 3 6-7"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled
                className={`mt-6 inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold ${
                  plan.highlight
                    ? "bg-accent/40 text-black/60"
                    : "border border-line-strong text-muted"
                } cursor-not-allowed`}
              >
                {plan.current ? "Current plan" : "Coming soon"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
        <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
          Activity
        </h2>
        <p className="mb-4 text-xs text-muted">
          Credit purchases and deductions will appear here.
        </p>
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" />}
          title="No activity yet"
          description="Your credit history will be listed here once billing is connected."
        />
      </section>
    </div>
  )
}
