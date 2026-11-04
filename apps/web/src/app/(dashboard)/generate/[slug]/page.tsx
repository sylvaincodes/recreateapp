import type { AdminTemplate } from "@repo/shared"
import { api } from "@/lib/api"
import { GenerationForm } from "@/components/modules/dashboard"
import { DashboardShell } from "@/components/layout"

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
      <DashboardShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
          <h2 className="font-display text-xl font-semibold text-foreground">
            Template not found
          </h2>
          {error && <p className="mt-2 text-sm text-muted">{error}</p>}
        </div>
      </DashboardShell>
    )
  }

  return (
    // <DashboardShell>
      <div className="max-w-4xl w-full px-4 py-8">
        <GenerationForm template={template} />
      </div>
    // </DashboardShell>
  )
}
