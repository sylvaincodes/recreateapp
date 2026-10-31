"use client"

import Link from "next/link"

export function Download() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-line bg-surface px-8 py-14 text-center md:px-16 md:py-20">
      <div className="absolute inset-0 bg-grid opacity-60" aria-hidden="true" />
      <div
        className="absolute -top-24 left-1/2 h-64 w-[640px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(184,255,46,0.18),transparent)]"
        aria-hidden="true"
      />

      <div className="relative flex flex-col items-center gap-6">
        <h2 className="max-w-2xl text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl md:text-5xl">
          Turn your next idea into an AI video.
        </h2>
        <p className="max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-lg">
          Pick a template, add your assets, and create cinematic AI videos in minutes.
        </p>

        <Link
          href="/upload"
          className="mt-2 inline-flex items-center justify-center rounded-full bg-accent px-6 py-3.5 text-base font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          Get started
        </Link>

        <p className="font-mono text-xs uppercase tracking-[0.18em] text-faint">
          Free on AI Video · Optional Pro · No credit card required
        </p>

        <p className="text-sm text-faint">
          Questions or feedback?{" "}
          <a
            href="mailto:siliconearts@gmail.com"
            className="text-accent transition-colors hover:text-accent-dim"
          >
            siliconearts@gmail.com
          </a>
        </p>
      </div>
    </div>
  )
}
