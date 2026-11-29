/**
 * Redact sensitive values from text before writing internal development logs.
 * Never use the result for user-facing errors.
 */
/** Signed upload URLs often carry secret query values echoed back in errors. */
export function secretsFromUrl(value: string): string[] {
  try {
    const url = new URL(value);
    return [
      value,
      ...Array.from(url.searchParams.values()).filter((item) => item.length > 0),
    ];
  } catch {
    return [];
  }
}

export function sanitizeLogText(
  value: string,
  secrets: Array<string | undefined> = [],
  limit = 200,
): string | undefined {
  let redacted = value;
  for (const secret of secrets) {
    if (secret) {
      redacted = redacted.split(secret).join("[redacted]");
    }
  }

  const sanitized = redacted
    .replace(/data:[^\s"'}\]]+/gi, "[redacted-data]")
    .replace(/\b(?:https?|asset):\/\/[^\s"',}\]]+/gi, "[redacted-url]")
    .replace(/Bearer\s+[^\s]+/gi, "Bearer [redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);

  return sanitized || undefined;
}
