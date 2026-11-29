import { describe, expect, it } from "vitest";
import { createModelSchema, updateModelSchema } from "@repo/shared";

const validModel = {
  providerKey: "FAL",
  modelId: "fal-ai/model",
  displayName: "Model",
};

describe("model provider key DTO", () => {
  it("accepts uppercase provider keys", () => {
    expect(createModelSchema.safeParse(validModel).success).toBe(true);
  });

  it("rejects lowercase provider keys", () => {
    expect(createModelSchema.safeParse({ ...validModel, providerKey: "fal" }).success).toBe(false);
    expect(updateModelSchema.safeParse({ providerKey: "kie" }).success).toBe(false);
  });
});
