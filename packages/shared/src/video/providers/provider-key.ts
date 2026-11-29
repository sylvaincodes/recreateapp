import { z } from "zod";

export const PROVIDER_KEYS = ["FAL", "KIE"] as const;

export const providerKeySchema = z.enum(PROVIDER_KEYS);

export type ProviderKey = (typeof PROVIDER_KEYS)[number];

export function isProviderKey(value: unknown): value is ProviderKey {
  return (
    typeof value === "string" &&
    (PROVIDER_KEYS as readonly string[]).includes(value)
  );
}

export function parseProviderKey(value: unknown): ProviderKey {
  const parsed = providerKeySchema.safeParse(value);
  if (!parsed.success) {
    throw new TypeError("Invalid provider key");
  }
  return parsed.data;
}
