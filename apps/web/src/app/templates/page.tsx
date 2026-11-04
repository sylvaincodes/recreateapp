import { PublicTemplateGallery } from "@/components/modules/templates"

export const dynamic = "force-dynamic"

export default function TemplatesPage() {
  return (
    <main className="min-h-screen bg-base">
      <PublicTemplateGallery />
    </main>
  )
}
