import { describe, expect, it } from "vitest";
import { sanitizeLogText, secretsFromUrl } from "./log-sanitizer.js";

describe("sanitizeLogText", () => {
  it("redacts secrets, data URLs, URLs, and bearer tokens", () => {
    const text =
      "key=kie_secret data:image/png;base64,AAAA https://r2.example.com/upload?sig=abc Bearer kie_secret";

    const sanitized = sanitizeLogText(text, ["kie_secret"]);

    expect(sanitized).toBe(
      "key=[redacted] [redacted-data] [redacted-url] Bearer [redacted]",
    );
  });

  it("returns undefined for empty text", () => {
    expect(sanitizeLogText("  ")).toBeUndefined();
  });

  it("extracts signed URL query secrets", () => {
    const secrets = secretsFromUrl(
      "https://r2.example.com/upload?signature=secret123&policy=policy456",
    );

    expect(secrets).toContain("secret123");
    expect(secrets).toContain("policy456");
    expect(
      sanitizeLogText("denied signature=secret123", secrets),
    ).toBe("denied signature=[redacted]");
  });
});
