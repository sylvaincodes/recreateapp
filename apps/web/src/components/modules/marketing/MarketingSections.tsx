"use client"

import { MarqueeRow } from "./MarqueeRow"
import { SectionHeading } from "./SectionHeading"
import { Features } from "./Features"
import { HowItWorks } from "./HowItWorks"
import { Pricing } from "./Pricing"
import { FAQ } from "./FAQ"
import { Download } from "./Download"

export function MarketingSections() {
  return (
    <>
      <section className="border-b border-line py-10" aria-label="AI capabilities">
        <div className="mx-auto max-w-6xl px-6">
          <p className="mb-6 text-center font-mono text-xs uppercase tracking-[0.24em] text-faint">
            AI Capabilities · Broad Model Support
          </p>
          <div className="relative overflow-hidden mask-fade-x">
            <div className="flex w-max animate-marquee">
              <MarqueeRow />
              <MarqueeRow />
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-20 border-b border-line py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading
            kicker="Features"
            title="Everything an AI video studio should be."
            description="From template to final cut, Recreate brings asset fusion, motion, effects, and upscaling into one cinematic workflow."
          />
          <Features />
        </div>
      </section>

      <section
        id="how-it-works"
        className="scroll-mt-20 border-b border-line bg-base-soft py-20 md:py-28"
      >
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading
            kicker="How it works"
            title="From template to final cut in three steps."
            description="Pick a template, add your assets, and let the AI recreate the video."
          />
          <HowItWorks />
        </div>
      </section>

      <section id="pricing" className="scroll-mt-20 border-b border-line bg-base-soft py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <SectionHeading
            kicker="Pricing"
            title="Free to start. Pro to create at scale."
            description="Start with curated AI templates and limited daily generations. Go Pro for unlimited recreation."
            align="center"
            className="mx-auto items-center text-center"
          />
          <Pricing />
          <p className="mt-8 text-center text-xs leading-relaxed text-faint">
            Subscriptions are billed securely. Cancel anytime.
          </p>
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 border-b border-line py-20 md:py-28">
        <div className="mx-auto max-w-3xl px-6">
          <SectionHeading
            kicker="FAQ"
            title="Straight answers, including the honest ones."
            align="center"
            className="mx-auto items-center text-center"
          />
          <FAQ />
        </div>
      </section>

      <section id="download" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-6">
          <Download />
        </div>
      </section>
    </>
  )
}
