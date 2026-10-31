"use client"

import Link from "next/link"

const pricingTiers = [
  {
    id: "free",
    name: "Recreate Free",
    price: "$0",
    cadence: "forever",
    cta: "Start free",
    features: [
      "Access to curated AI templates",
      "Limited daily generations",
      "Community remixes",
    ],
  },
  {
    id: "pro",
    name: "Recreate Pro",
    price: "$9",
    cadence: "/mo",
    cta: "Go Pro",
    highlight: true,
    features: [
      "Unlimited AI generations",
      "Priority generation queue",
      "Full-resolution export",
      "Commercial license",
    ],
  },
  {
    id: "pro-yearly",
    name: "Recreate Pro Yearly",
    price: "$99",
    cadence: "/yr",
    cta: "Go Pro yearly",
    highlight: true,
    features: [
      "Everything in Pro",
      "Save on multi-month billing",
      "Early access to new models",
    ],
  },
]

export function Pricing() {
  return (
    <div className="mx-auto mt-14 grid max-w-5xl gap-6 md:grid-cols-3">
      {pricingTiers.map((tier) => (
        <div
          key={tier.id}
          className={`relative flex flex-col rounded-2xl border p-7 ${
            tier.highlight
              ? "border-accent/50 bg-surface shadow-[0_0_0_1px_rgba(184,255,46,0.25),0_40px_120px_-50px_rgba(184,255,46,0.4)]"
              : "border-line bg-surface"
          }`}
        >
          {tier.highlight && (
            <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-black">
              Best value
            </span>
          )}

          <h3 className="font-display text-lg font-semibold tracking-tight text-foreground">
            {tier.name}
          </h3>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="font-display text-4xl font-semibold tracking-tight text-foreground">
              {tier.price}
            </span>
            {tier.cadence && <span className="text-sm text-faint">{tier.cadence}</span>}
          </div>

          {tier.cta && (
            <Link
              href="/upload"
              className={`mt-6 inline-flex items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition-colors ${
                tier.highlight
                  ? "bg-accent text-black hover:bg-accent-dim"
                  : "border border-line-strong bg-base text-foreground hover:border-accent/50 hover:bg-surface-2"
              }`}
            >
              {tier.cta}
            </Link>
          )}

          <ul className="mt-6 flex flex-1 flex-col gap-3">
            {tier.features.map((feature) => (
              <li key={feature} className="flex gap-2.5 text-sm text-muted">
                <svg
                  viewBox="0 0 16 16"
                  className={`mt-0.5 h-4 w-4 shrink-0 ${tier.highlight ? "text-accent" : "text-faint"}`}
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
        </div>
      ))}
    </div>
  )
}
