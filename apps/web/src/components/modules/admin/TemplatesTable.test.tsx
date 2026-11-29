import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { render } from "@testing-library/react"
import type { AdminTemplate } from "@repo/shared"
import { TemplatesTable } from "./TemplatesTable"

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} />
  ),
}))

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

vi.mock("@/lib/api", () => {
  class ApiError extends Error {
    status: number
    issues: unknown[] = []

    constructor(status: number, message?: string) {
      super(message ?? `API error: ${status}`)
      this.status = status
    }
  }

  return { ApiError, api: { admin: { templates: {} } } }
})

const DEFAULT_POSTER = "/Edit_image_removing_phone_8a471e64.jpg"

function makeTemplate(overrides: {
  posterUrl?: string | null
  settingsPosterUrl?: string | null
}): AdminTemplate {
  return {
    id: "template-1",
    slug: "test-template",
    status: "PUBLISHED",
    createdAt: "2026-11-29T00:00:00.000Z",
    updatedAt: "2026-11-29T00:00:00.000Z",
    accessLevel: "PAID",
    customerCostMicros: 0,
    creditCost: 10,
    estimatedProviderCostMicros: 0,
    activeVersion: {
      id: "version-1",
      templateId: "template-1",
      versionNumber: 1,
      name: "Test Template",
      description: null,
      modelId: "fal-ai/test",
      aspectRatio: "9:16",
      durationSeconds: 10,
      creditCost: 10,
      accessLevel: "PAID",
      promptTemplate: "{{subject}}",
      negativePrompt: null,
      posterUrl: overrides.posterUrl,
      settingsJson: overrides.settingsPosterUrl
        ? { posterUrl: overrides.settingsPosterUrl }
        : null,
      createdAt: "2026-11-29T00:00:00.000Z",
      customerCostMicros: 0,
      estimatedProviderCostMicros: 0,
    },
  }
}

function renderTable(templates: AdminTemplate[]) {
  return render(
    <TemplatesTable
      session={null}
      templates={templates}
      filter="ALL"
      onFilterChange={vi.fn()}
    />,
  )
}

describe("TemplatesTable poster", () => {
  it("uses the top-level posterUrl returned by the API", () => {
    const posterUrl = "https://cdn.example.com/poster/real.jpg"
    const { container } = renderTable([makeTemplate({ posterUrl })])

    expect(container.querySelector("img")).toHaveAttribute("src", posterUrl)
  })

  it("falls back to settingsJson.posterUrl for legacy data", () => {
    const settingsPosterUrl = "https://cdn.example.com/poster/legacy.jpg"
    const { container } = renderTable([makeTemplate({ settingsPosterUrl })])

    expect(container.querySelector("img")).toHaveAttribute("src", settingsPosterUrl)
  })

  it("uses the default poster when no poster is available", () => {
    const { container } = renderTable([makeTemplate({})])

    expect(container.querySelector("img")).toHaveAttribute("src", DEFAULT_POSTER)
  })
})
