import { describe, expect, it } from "vitest";
import {
  formatProviderDiagnostic,
  toVideoProviderError,
  VideoProviderError,
  type ProviderErrorCode,
} from "./provider-error.js";

const SECRET_MARKERS = [
  "fal_key_secret",
  "https://provider.example.com/video?prompt=secret",
  "a very private prompt",
];

describe("provider errors", () => {
  it("maps known upstream failures to typed codes", () => {
    expect(toVideoProviderError({ status: 429 }).code).toBe("PROVIDER_RATE_LIMITED");
    expect(toVideoProviderError({ status: 504 }).code).toBe("PROVIDER_TIMEOUT");
    expect(toVideoProviderError(new Error("ETIMEDOUT")).code).toBe("PROVIDER_TIMEOUT");
    expect(toVideoProviderError(new Error("boom")).code).toBe("PROVIDER_JOB_FAILED");
  });

  it("keeps existing typed errors unchanged", () => {
    const original = new VideoProviderError("PROVIDER_DISABLED");
    expect(toVideoProviderError(original, "PROVIDER_TIMEOUT")).toBe(original);
  });

  it.each([
    "UNKNOWN_PROVIDER",
    "PROVIDER_DISABLED",
    "PROVIDER_NOT_REGISTERED",
    "PROVIDER_MISCONFIGURED",
    "PROVIDER_CAP_REACHED",
    "PROVIDER_RATE_LIMITED",
    "PROVIDER_TIMEOUT",
    "PROVIDER_JOB_FAILED",
  ] satisfies ProviderErrorCode[])("sanitizes %s messages", (code) => {
    const error = new VideoProviderError(code);
    for (const marker of SECRET_MARKERS) {
      expect(error.message).not.toContain(marker);
    }
    expect(error.message).not.toContain("http://");
    expect(error.message).not.toContain("https://");
  });

  it("does not copy upstream messages into provider errors", () => {
    const error = new Error(
      `failed ${SECRET_MARKERS.join(" ")} at https://provider.example.com/video`,
    );
    const converted = toVideoProviderError(error, "PROVIDER_JOB_FAILED");
    for (const marker of SECRET_MARKERS) {
      expect(converted.message).not.toContain(marker);
    }
    expect(converted.message).not.toContain("https://");
  });

  it("formats sanitized diagnostic details for logs", () => {
    expect(
      formatProviderDiagnostic({
        code: 422,
        failCode: "400",
        message: "[redacted-data]",
        fields: ["code", "data", "data.taskId"],
      }),
    ).toBe(
      "code=422 failCode=400 msg=[redacted-data] fields=code,data,data.taskId",
    );
    expect(formatProviderDiagnostic(undefined)).toBeUndefined();
  });
});
