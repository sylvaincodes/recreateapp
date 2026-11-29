import { describe, expect, it } from "vitest";
import { parseFalCredentials } from "./fal-config.js";

describe("FAL server configuration", () => {
  it("accepts a non-empty credential without changing it", () => {
    expect(parseFalCredentials(" fal_key_secret ")).toBe("fal_key_secret");
  });

  it("fails closed without leaking the credential", () => {
    for (const value of [undefined, null, "", "   "]) {
      expect(() => parseFalCredentials(value)).toThrow(
        expect.objectContaining({ code: "PROVIDER_MISCONFIGURED" }),
      );
    }

    try {
      parseFalCredentials(undefined);
    } catch (error) {
      expect((error as Error).message).not.toContain("fal_key_secret");
      expect((error as Error).message).not.toContain("https://");
    }
  });
});
