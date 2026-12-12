import type { AdminTemplate } from "@repo/shared"
import { api } from "@/lib/api"
import { GenerationForm } from "@/components/modules/dashboard"

export default async function GeneratePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  let template: AdminTemplate | null = null
  let error: string | null = null

  try {
    template = await api.templates.getBySlug(slug)
  } catch (err) {
    error = err instanceof Error ? err.message : "Template not found"
  }

  if (!template) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <h2 className="font-display text-xl font-semibold text-foreground">
          Template not found
        </h2>
        {error && <p className="mt-2 text-sm text-muted">{error}</p>}
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <GenerationForm template={template} />
    </div>
  )
}
