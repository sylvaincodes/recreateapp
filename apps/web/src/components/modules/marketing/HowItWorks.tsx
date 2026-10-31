"use client"

const steps = [
  { step: "Step 01", title: "Pick a Template", description: "Choose the base video you want to recreate." },
  { step: "Step 02", title: "Add Your Assets", description: "Drop in your images to drive the scene." },
  { step: "Step 03", title: "Recreate & Polish", description: "Generate the final cinematic cut and upscale." },
]

export function HowItWorks() {
  return (
    <ol className="mt-14 grid gap-4 md:grid-cols-3">
      {steps.map((step, index) => (
        <li
          key={step.step}
          className="relative flex flex-col rounded-2xl border border-line bg-surface p-6"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-accent/50 bg-accent/10 font-display text-sm font-semibold text-accent">
              {index + 1}
            </span>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-faint">
              {step.step}
            </span>
          </div>
          <h3 className="mt-5 font-display text-lg font-semibold tracking-tight text-foreground">
            {step.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {step.description}
          </p>
        </li>
      ))}
    </ol>
  )
}
