import { describe, expect, it } from "vitest";
import { MockVideoAdapter } from "./mock-video.adapter.js";
import { createVideoProviderRegistry } from "./registry.js";
import { VideoProviderError } from "./provider-error.js";

describe("video provider registry", () => {
  it("resolves the exact registered provider", () => {
    const fal = new MockVideoAdapter({ providerKey: "FAL" });
    const registry = createVideoProviderRegistry([fal]);

    expect(registry.resolve("FAL")).toBe(fal);
    expect(registry.has("FAL")).toBe(true);
  });

  it("fails unknown and unregistered providers without falling back", () => {
    const fal = new MockVideoAdapter({ providerKey: "FAL" });
    const registry = createVideoProviderRegistry([fal]);

    expect(() => registry.resolve("UNKNOWN")).toThrow(
      expect.objectContaining({ code: "UNKNOWN_PROVIDER" }) as VideoProviderError,
    );
    expect(() => registry.resolve("fal")).toThrow(
      expect.objectContaining({ code: "UNKNOWN_PROVIDER" }) as VideoProviderError,
    );
    expect(() => registry.resolve("KIE")).toThrow(
      expect.objectContaining({ code: "PROVIDER_NOT_REGISTERED" }) as VideoProviderError,
    );
    expect(() => registry.resolve("KIE")).not.toBe(fal);
  });

  it("fails disabled providers even when an adapter is registered", () => {
    const fal = new MockVideoAdapter({ providerKey: "FAL" });
    const registry = createVideoProviderRegistry([fal], {
      disabledProviderKeys: ["FAL"],
    });

    expect(() => registry.resolve("FAL")).toThrow(
      expect.objectContaining({ code: "PROVIDER_DISABLED" }) as VideoProviderError,
    );
  });
});
