import { describe, expect, it } from "vitest";
import {
  buildModelPickerItems,
  groupModelPickerItems,
  type PickerModelInput,
  type PickerPriceInput,
} from "./provider-settings.js";

const models: PickerModelInput[] = [
  {
    id: "fal-1",
    providerKey: "FAL",
    modelId: "fal-ai/text",
    displayName: "Fal Text",
    isActive: true,
    capabilities: {
      mode: "TEXT_TO_VIDEO",
      resolutions: ["1080p", "720p"],
      durations: [5, 10],
    },
  },
  {
    id: "fal-2",
    providerKey: "FAL",
    modelId: "fal-ai/image",
    displayName: "Fal Image",
    isActive: true,
    capabilities: {
      mode: "IMAGE_TO_VIDEO",
      resolutions: ["1080p"],
      durations: [5],
    },
  },
  {
    id: "fal-off",
    providerKey: "FAL",
    modelId: "fal-ai/off",
    displayName: "Fal Inactive",
    isActive: false,
    capabilities: { mode: "TEXT_TO_VIDEO" },
  },
  {
    id: "kie-1",
    providerKey: "KIE",
    modelId: "kie/text",
    displayName: "Kie Text",
    isActive: true,
    capabilities: { mode: "TEXT_TO_VIDEO", durations: [10] },
  },
];

const prices: PickerPriceInput[] = [
  {
    modelId: "fal-1",
    pricingType: "PER_SECOND",
    pricePerUnitMicros: 400,
    audio: true,
    effectiveTo: null,
  },
  {
    modelId: "kie-1",
    pricingType: "PER_VIDEO",
    pricePerUnitMicros: 2_000,
    audio: false,
    effectiveTo: null,
  },
  {
    modelId: "fal-2",
    pricingType: "PER_SECOND",
    pricePerUnitMicros: 100,
    effectiveTo: "2020-01-01T00:00:00.000Z",
  },
];

describe("model picker catalogue", () => {
  it("hides inactive models and models on disabled providers", () => {
    const items = buildModelPickerItems({
      models,
      prices,
      enabledProviders: ["FAL"],
    });

    expect(items.map((item) => item.id)).toEqual(["fal-1", "fal-2"]);
    expect(items.every((item) => item.provider === "FAL")).toBe(true);
    expect(items.every((item) => item.status === "ENABLED")).toBe(true);
  });

  it("filters by template mode", () => {
    const items = buildModelPickerItems({
      models,
      prices,
      enabledProviders: ["FAL"],
      modeFilter: "IMAGE_TO_VIDEO",
    });

    expect(items.map((item) => item.id)).toEqual(["fal-2"]);
  });

  it("exposes provider, price, cost, audio, duration and resolutions", () => {
    const items = buildModelPickerItems({
      models,
      prices,
      enabledProviders: ["FAL", "KIE"],
      durationSeconds: 10,
    });
    const falText = items.find((item) => item.id === "fal-1");
    const kieText = items.find((item) => item.id === "kie-1");

    expect(falText).toMatchObject({
      provider: "FAL",
      providerLabel: "Fal",
      mode: "TEXT_TO_VIDEO",
      pricePerSecondMicros: 400,
      estimatedCostMicros: 4_000,
      audioSupported: true,
      maxDurationSec: 10,
      resolutions: ["1080p", "720p"],
    });
    expect(kieText).toMatchObject({
      provider: "KIE",
      pricePerSecondMicros: null,
      estimatedCostMicros: 2_000,
    });
  });

  it("groups items by provider without mixing providers", () => {
    const groups = groupModelPickerItems(
      buildModelPickerItems({
        models,
        prices,
        enabledProviders: ["FAL", "KIE"],
      }),
    );

    expect(groups.map((group) => group.provider)).toEqual(["FAL", "KIE"]);
    expect(groups.every((group) =>
      group.models.every((model) => model.provider === group.provider),
    )).toBe(true);
  });
});
