"use client"

const marqueeItems = [
  "Template Recreation",
  "Asset Fusion",
  "Cinematic Camera",
  "AI Motion",
  "AI VFX",
  "AI Upscale",
]

export function MarqueeRow() {
  return (
    <ul className="flex shrink-0 items-center gap-12 pr-12" aria-hidden="true">
      {marqueeItems.map((item) => (
        <li
          key={item}
          className="font-display text-lg font-medium tracking-tight text-faint/80 transition-colors hover:text-accent"
        >
          {item}
        </li>
      ))}
    </ul>
  )
}
