import type { ProviderKey } from "./provider-key.js";

export const PROVIDER_ERROR_CODES = [
  "UNKNOWN_PROVIDER",
  "PROVIDER_DISABLED",
  "PROVIDER_NOT_REGISTERED",
  "PROVIDER_MISCONFIGURED",
  "PROVIDER_CAP_REACHED",
  "PROVIDER_RATE_LIMITED",
  "PROVIDER_TIMEOUT",
  "PROVIDER_JOB_FAILED",
] as const;

export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number];

export type GenerationFailureCode = ProviderErrorCode | "GENERATION_FAILED";

const DEFAULT_MESSAGES: Record<ProviderErrorCode, string> = {
  UNKNOWN_PROVIDER: "Unknown video provider.",
  PROVIDER_DISABLED: "Video provider is disabled.",
  PROVIDER_NOT_REGISTERED: "Video provider is not available.",
  PROVIDER_MISCONFIGURED: "Video provider is not configured.",
  PROVIDER_CAP_REACHED: "This provider is temporarily unavailable. Please try again later.",
  PROVIDER_RATE_LIMITED: "Video provider rate limit reached.",
  PROVIDER_TIMEOUT: "Video provider request timed out.",
  PROVIDER_JOB_FAILED: "Video provider job failed.",
};

export class VideoProviderError extends Error {
  public readonly code: ProviderErrorCode;
  public readonly providerKey?: ProviderKey;

  constructor(
    code: ProviderErrorCode,
    message?: string,
    providerKey?: ProviderKey,
  ) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = "VideoProviderError";
    this.code = code;
    this.providerKey = providerKey;
  }
}

export function isVideoProviderError(value: unknown): value is VideoProviderError {
  return value instanceof VideoProviderError;
}

function numericStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const candidate =
    (error as { status?: unknown }).status ??
    (error as { statusCode?: unknown }).statusCode ??
    (error as { response?: { status?: unknown } }).response?.status;
  return typeof candidate === "number" ? candidate : undefined;
}

function mentions(error: unknown, terms: readonly string[]): boolean {
  if (!error || typeof error !== "object") return false;
  const message = (error as { message?: unknown }).message;
  if (typeof message !== "string") return false;
  const lowercased = message.toLowerCase();
  return terms.some((term) => lowercased.includes(term));
}

export function isProviderTimeout(error: unknown): boolean {
  const status = numericStatus(error);
  return (
    status === 408 ||
    status === 504 ||
    mentions(error, ["timeout", "timed out", "etimedout"])
  );
}

export function toVideoProviderError(
  error: unknown,
  fallback: ProviderErrorCode = "PROVIDER_JOB_FAILED",
  providerKey?: ProviderKey,
): VideoProviderError {
  if (isVideoProviderError(error)) return error;

  const status = numericStatus(error);
  if (status === 429 || mentions(error, ["rate limit", "too many requests"])) {
    return new VideoProviderError("PROVIDER_RATE_LIMITED", undefined, providerKey);
  }
  if (isProviderTimeout(error)) {
    return new VideoProviderError("PROVIDER_TIMEOUT", undefined, providerKey);
  }
  return new VideoProviderError(fallback, undefined, providerKey);
}
