import { parseProviderKey } from "@repo/shared"

export function normalizeProviderKey(value: string) {
  return parseProviderKey(value.trim().toUpperCase())
}
