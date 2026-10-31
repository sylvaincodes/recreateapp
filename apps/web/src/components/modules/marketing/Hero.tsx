"use client"

import Link from "next/link"
import { Kicker } from "./Kicker"
import { PhoneMockup } from "./PhoneMockup"

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="absolute inset-0 bg-grid mask-fade-b opacity-70" aria-hidden="true" />
      <div
        className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(184,255,46,0.14),transparent)]"
        aria-hidden="true"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 py-20 md:grid-cols-[1.15fr_0.85fr] md:py-28">
        <div className="flex flex-col items-start gap-7">
          <Kicker>AI Video · Asset Recreation</Kicker>

          <h1 className="text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Turn your footage into a <span className="text-accent">cinematic AI video.</span>
          </h1>

          <p className="max-w-xl text-pretty text-lg leading-relaxed text-muted">
            Pick a template video, add your own images, and Recreate blends your assets into
            a new cinematic AI video. No prompt needed.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/templates"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-base font-semibold text-black transition-colors hover:bg-accent-dim"
            >
              Start creating
            </Link>
            <Link
              href="#how-it-works"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-line-strong bg-surface px-6 py-3.5 text-base font-semibold text-foreground transition-colors hover:border-accent/50 hover:bg-surface-2"
            >
              See how it works
              <svg
                viewBox="0 0 16 16"
                className="h-4 w-4"
                aria-hidden="true"
                fill="none"
              >
                <path
                  d="M3 8h9m0 0L8.5 4.5M12 8l-3.5 3.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Link>
          </div>

          <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
            {["Template Videos", "Asset Fusion", "Cinematic Camera", "AI Upscale"].map(
              (point) => (
                <li key={point} className="flex items-center gap-2 text-sm text-faint">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-4 w-4 text-accent"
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
                  {point}
                </li>
              ),
            )}
          </ul>
        </div>

        <div className="relative flex justify-center md:justify-end">
          <PhoneMockup />
          <div
            className="pointer-events-none absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(closest-side,rgba(102,230,255,0.14),transparent)]"
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  )
}
