"use client"

import Link from "next/link"

const features = [
  {
    id: "template-recreation",
    kicker: "01",
    title: "Template Recreation",
    description: "Pick a base video and reshape it around your own assets.",
  },
  {
    id: "asset-fusion",
    kicker: "02",
    title: "Asset Fusion",
    description: "Blend your images into one cohesive cinematic scene.",
  },
  {
    id: "cinematic-camera",
    kicker: "03",
    title: "Cinematic Camera",
    description: "Drive the camera with cinematic moves.",
  },
  {
    id: "ai-motion",
    kicker: "04",
    title: "AI Motion",
    description: "Add lifelike motion to your recreated scenes.",
  },
  {
    id: "ai-vfx",
    kicker: "05",
    title: "AI VFX",
    description: "Layer generative effects into your scenes.",
  },
  {
    id: "ai-upscale",
    kicker: "06",
    title: "AI Upscale",
    description: "Polish renders to broadcast-ready quality.",
  },
]

export function Features() {
  return (
    <div className="mt-14 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
      {features.map((feature) => (
        <article
          key={feature.id}
          className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:bg-surface-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs tracking-[0.2em] text-faint">
              {feature.kicker}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-line-strong transition-colors group-hover:bg-accent" />
          </div>

          <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-foreground">
            {feature.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {feature.description}
          </p>

          <div
            className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,rgba(184,255,46,0.14),transparent)] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            aria-hidden="true"
          />
        </article>
      ))}
    </div>
  )
}
