import { z } from "zod";
import { VideoProviderError } from "./provider-error.js";

const falCredentialsSchema = z.string().trim().min(1);

/**
 * Validates a FAL credential supplied by server-only configuration.
 * Callers own reading the environment; shared code never reads environment variables.
 * The credential is never included in the returned error message.
 */
export function parseFalCredentials(value: unknown): string {
  const parsed = falCredentialsSchema.safeParse(value);
  if (!parsed.success) {
    throw new VideoProviderError("PROVIDER_MISCONFIGURED");
  }
  return parsed.data;
}
