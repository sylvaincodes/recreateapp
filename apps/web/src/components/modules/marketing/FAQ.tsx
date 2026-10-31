"use client"

const faqs = [
  {
    question: "Do I need any technical skill to recreate a video?",
    answer:
      "No. Pick a template video, add your own images, and Recreate does the rest. No prompt engineering, no render farms, no pipelines required.",
  },
  {
    question: "What can Recreate remake?",
    answer:
      "Recreate starts from template videos and fuses your own assets into new cinematic scenes. Your images drive the subject, motion, and composition.",
  },
  {
    question: "How much does it cost?",
    answer:
      "The Free plan gives you curated templates and limited daily generations. Pro unlocks unlimited recreation and full-resolution export. See the pricing section.",
  },
  {
    question: "Can I use recreated videos commercially?",
    answer:
      "Yes, Pro includes a commercial license. Free-tier generations may be subject to template-level terms.",
  },
]

export function FAQ() {
  return (
    <div className="mt-12 flex flex-col gap-3">
      {faqs.map((item) => (
        <details
          key={item.question}
          className="group rounded-2xl border border-line bg-surface px-5 open:border-accent/40 open:bg-surface-2"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-display text-base font-semibold text-foreground marker:content-['']">
            {item.question}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-muted transition-transform duration-200 group-open:rotate-45 group-open:border-accent/50 group-open:text-accent">
              <svg
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M8 3v10M3 8h10"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </summary>
          <p className="pb-5 pr-10 text-sm leading-relaxed text-muted">
            {item.answer}
          </p>
        </details>
      ))}
    </div>
  )
}
