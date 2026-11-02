import { z } from "zod"

export const SLUG_MAX_LENGTH = 60

export const RESERVED_SLUGS = ["new", "admin", "api"] as const

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function normalizeSlug(input: string): string {
  const slug = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "")

  return slug || "template"
}

export function isReservedSlug(slug: string): boolean {
  return (RESERVED_SLUGS as readonly string[]).includes(slug)
}

export function suggestSlug(base: string, attempt = 2): string {
  const root = normalizeSlug(base)
  const suffix = `-${attempt}`
  const trimmed = root
    .slice(0, Math.max(1, SLUG_MAX_LENGTH - suffix.length))
    .replace(/-+$/g, "")

  return `${trimmed || "template"}${suffix}`
}

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required")
  .max(SLUG_MAX_LENGTH, `Slug must be at most ${SLUG_MAX_LENGTH} characters`)
  .regex(
    slugPattern,
    "Slug must contain lowercase letters, numbers, and single hyphens",
  )
  .refine((value) => !isReservedSlug(value), "This slug is reserved")
