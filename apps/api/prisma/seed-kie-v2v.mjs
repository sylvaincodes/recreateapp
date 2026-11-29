import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const PROVIDER_KEY = "KIE";
const PRICE_EFFECTIVE_BASE = new Date("2026-11-29T00:00:00.000Z");
const DEFAULT_PRICING_TYPE = "PER_SECOND";
const DEFAULT_BILLING_BASIS = "OUTPUT";
const DEFAULT_AUDIO = null;
const ASPECT_RATIOS = [
  "1:1",
  "4:3",
  "3:4",
  "16:9",
  "9:16",
  "21:9",
  "adaptive",
];

function durationChoices(maximum) {
  return Array.from({ length: Math.max(0, maximum - 4 + 1) }, (_, index) => index + 4);
}

function seedanceModel({
  displayName,
  modelId,
  resolutions,
  durationSeconds,
  maxReferenceImages,
  docsUrl,
  notes,
  prices,
}) {
  return {
    providerKey: PROVIDER_KEY,
    displayName,
    modelId,
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "reference_video_urls",
    sourceVideoIsArray: true,
    aspectRatioField: "aspect_ratio",
    aspectRatios: ASPECT_RATIOS,
    durationField: "duration",
    durationValueType: "number",
    resolutionField: "resolution",
    resolutions,
    durations: durationChoices(durationSeconds),
    maxDurationSec: durationSeconds,
    referenceImagesField: "reference_image_urls",
    referenceImagesIsArray: true,
    maxReferenceImages,
    extraParams: { generate_audio: true, nsfw_checker: false },
    docsUrl,
    notes,
    prices,
  };
}

function wanPrice({ resolution, seconds, audio, pricePerUnitMicros }) {
  return {
    variantKey: `${resolution}-${seconds}s-${audio ? "audio" : "no-audio"}`,
    resolution,
    audio,
    pricingType: "PER_VIDEO",
    pricePerUnitMicros,
    pricingConfig: { durationSeconds: seconds },
  };
}

const MODELS = [
  {
    providerKey: PROVIDER_KEY,
    displayName: "Kie Video Upscaler",
    modelId: "video/upscale",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    durations: [],
    maxDurationSec: 60,
    resolutionField: "resolution",
    resolutions: ["1080P", "2K", "4K"],
    extraParams: null,
    docsUrl: "https://kie.ai/video-upscaler",
    notes:
      "Prompt is accepted but unused. Low-cost testing tier: $0.0075/s at 1080P, $0.015/s at 2K, $0.03/s at 4K; 1080P is cheapest.",
    prices: [
      { variantKey: "1080P", resolution: "1080P", pricePerUnitMicros: 7_500 },
      { variantKey: "2K", resolution: "2K", pricePerUnitMicros: 15_000 },
      { variantKey: "4K", resolution: "4K", pricePerUnitMicros: 30_000 },
    ],
  },
  {
    providerKey: PROVIDER_KEY,
    displayName: "Kling 2.6 Motion Control",
    modelId: "kling-2.6/motion-control",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_urls",
    sourceVideoIsArray: true,
    resolutionField: "mode",
    resolutions: ["720p", "1080p"],
    maxDurationSec: 30,
    referenceImagesField: "input_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 1,
    extraParams: { character_orientation: "video" },
    docsUrl: "https://kie.ai/kling-2.6-motion-control",
    notes: "Lower-cost motion transfer; 720p is the cheaper tier.",
    prices: [
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 63_000 },
      { variantKey: "1080p", resolution: "1080p", pricePerUnitMicros: 101_000 },
    ],
  },
  {
    providerKey: PROVIDER_KEY,
    displayName: "Kling 3.0 Motion Control",
    modelId: "kling-3.0/motion-control",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_urls",
    sourceVideoIsArray: true,
    resolutionField: "mode",
    resolutions: ["720p", "1080p"],
    maxDurationSec: 30,
    referenceImagesField: "input_urls",
    referenceImagesIsArray: true,
    maxReferenceImages: 1,
    extraParams: { character_orientation: "video" },
    docsUrl: "https://kie.ai/kling-3-motion-control",
    notes: "High-quality production tier; 1080p is the premium tier.",
    prices: [
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 113_500 },
      { variantKey: "1080p", resolution: "1080p", pricePerUnitMicros: 151_000 },
    ],
  },
  {
    providerKey: PROVIDER_KEY,
    displayName: "Topaz Video Upscaler",
    modelId: "topaz/video-upscale",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_url",
    sourceVideoIsArray: false,
    resolutionField: "upscale_factor",
    resolutions: ["1x", "2x", "4x"],
    maxDurationSec: 60,
    extraParams: { nsfw_checker: true },
    docsUrl: "https://kie.ai/topaz-video-upscaler",
    notes:
      "Prompt is accepted but unused. High-quality upscale; 1x/2x cheaper, 4x premium.",
    prices: [
      { variantKey: "1x", resolution: "1x", pricePerUnitMicros: 40_000 },
      { variantKey: "2x", resolution: "2x", pricePerUnitMicros: 40_000 },
      { variantKey: "4x", resolution: "4x", pricePerUnitMicros: 70_000 },
    ],
  },
  seedanceModel({
    displayName: "Seedance 2 Mini",
    modelId: "bytedance/seedance-2-mini",
    resolutions: ["480p", "720p"],
    durationSeconds: 15,
    maxReferenceImages: 9,
    docsUrl: "https://kie.ai/seedance-2-0-mini",
    notes:
      "Lower-cost motion transfer; 480p is the cheapest tier at $0.012/s with video input. Reference-video billing covers input plus output duration.",
    prices: [
      { variantKey: "480p", resolution: "480p", pricePerUnitMicros: 12_000 },
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 25_000 },
    ],
  }),
  seedanceModel({
    displayName: "Seedance 2 Fast",
    modelId: "bytedance/seedance-2-fast",
    resolutions: ["480p", "720p"],
    durationSeconds: 15,
    maxReferenceImages: 9,
    docsUrl: "https://kie.ai/seedance-2-0",
    notes:
      "Fast motion transfer tier; 480p is the cheaper option at $0.034/s with video input.",
    prices: [
      { variantKey: "480p", resolution: "480p", pricePerUnitMicros: 34_000 },
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 75_000 },
    ],
  }),
  seedanceModel({
    displayName: "Seedance 2",
    modelId: "bytedance/seedance-2",
    resolutions: ["480p", "720p", "1080p", "4k"],
    durationSeconds: 15,
    maxReferenceImages: 9,
    docsUrl: "https://kie.ai/seedance-2-0",
    notes:
      "High-quality Seedance tier with 4K output; 480p is the cheapest tier.",
    prices: [
      { variantKey: "480p", resolution: "480p", pricePerUnitMicros: 57_500 },
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 125_000 },
      { variantKey: "1080p", resolution: "1080p", pricePerUnitMicros: 310_000 },
      { variantKey: "4k", resolution: "4k", pricePerUnitMicros: 640_000 },
    ],
  }),
  seedanceModel({
    displayName: "Seedance 2.5 Flash",
    modelId: "bytedance/seedance-2-5-flash",
    resolutions: ["480p", "720p"],
    durationSeconds: 30,
    maxReferenceImages: 10,
    docsUrl: "https://kie.ai/seedance-2-5-flash",
    notes:
      "Fast 2.5-tier motion transfer; 480p is the cheaper tier at $0.0575/s with video input.",
    prices: [
      { variantKey: "480p", resolution: "480p", pricePerUnitMicros: 57_500 },
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 127_500 },
    ],
  }),
  seedanceModel({
    displayName: "Seedance 2.5",
    modelId: "bytedance/seedance-2-5",
    resolutions: ["480p", "720p", "1080p", "4k"],
    durationSeconds: 30,
    maxReferenceImages: 30,
    docsUrl: "https://kie.ai/seedance-2-5",
    notes:
      "Premium 2.5-tier motion transfer with native 4K; 480p is the cheapest tier.",
    prices: [
      { variantKey: "480p", resolution: "480p", pricePerUnitMicros: 85_000 },
      { variantKey: "720p", resolution: "720p", pricePerUnitMicros: 190_000 },
      { variantKey: "1080p", resolution: "1080p", pricePerUnitMicros: 475_000 },
      { variantKey: "4k", resolution: "4k", pricePerUnitMicros: 775_000 },
    ],
  }),
  {
    providerKey: PROVIDER_KEY,
    displayName: "Wan 2.6 Flash Video-to-Video",
    modelId: "wan/2-6-flash-video-to-video",
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoField: "video_urls",
    sourceVideoIsArray: true,
    resolutionField: "resolution",
    resolutions: ["720p", "1080p"],
    durationField: "duration",
    durationValueType: "string",
    durations: ["5", "10"],
    maxDurationSec: 10,
    extraParams: { multi_shots: false, nsfw_checker: false },
    docsUrl: "https://kie.ai/wan-2-6-flash",
    notes:
      "Fast per-video motion transfer; 5s and 10s tiers, with optional audio at a higher price.",
    prices: [
      wanPrice({ resolution: "720p", seconds: 5, audio: false, pricePerUnitMicros: 100_000 }),
      wanPrice({ resolution: "720p", seconds: 10, audio: false, pricePerUnitMicros: 200_000 }),
      wanPrice({ resolution: "1080p", seconds: 5, audio: false, pricePerUnitMicros: 150_000 }),
      wanPrice({ resolution: "1080p", seconds: 10, audio: false, pricePerUnitMicros: 300_000 }),
      wanPrice({ resolution: "720p", seconds: 5, audio: true, pricePerUnitMicros: 200_000 }),
      wanPrice({ resolution: "720p", seconds: 10, audio: true, pricePerUnitMicros: 400_000 }),
      wanPrice({ resolution: "1080p", seconds: 5, audio: true, pricePerUnitMicros: 300_000 }),
      wanPrice({ resolution: "1080p", seconds: 10, audio: true, pricePerUnitMicros: 600_000 }),
    ],
  },
];

function toCapabilities(model) {
  return {
    mode: model.mode ?? "VIDEO_TO_VIDEO",
    promptField: model.promptField ?? "prompt",
    sourceVideoField: model.sourceVideoField ?? "video_url",
    sourceVideoIsArray: model.sourceVideoIsArray ?? false,
    negativePromptField: model.negativePromptField ?? null,
    aspectRatioField: model.aspectRatioField ?? null,
    durationField: model.durationField ?? null,
    durationValueType: model.durationValueType ?? "number",
    resolutionField: model.resolutionField ?? null,
    aspectRatios: model.aspectRatios ?? [],
    durations: model.durations ?? [],
    maxDurationSec: model.maxDurationSec ?? null,
    resolutions: model.resolutions ?? [],
    referenceImagesField: model.referenceImagesField ?? null,
    referenceImagesIsArray: model.referenceImagesIsArray ?? false,
    maxReferenceImages: model.maxReferenceImages ?? 0,
    referenceSyntax: model.referenceSyntax ?? null,
    extraParams: model.extraParams ?? null,
    docsUrl: model.docsUrl ?? null,
    notes: model.notes ?? null,
  };
}

function priceFields(model, spec) {
  return {
    pricingType: spec.pricingType ?? model.pricingType ?? DEFAULT_PRICING_TYPE,
    billingBasis: spec.billingBasis ?? model.billingBasis ?? DEFAULT_BILLING_BASIS,
    resolution: spec.resolution ?? null,
    audio: spec.audio ?? model.audio ?? DEFAULT_AUDIO,
    pricePerUnitMicros: spec.pricePerUnitMicros,
    pricingConfig: spec.pricingConfig ?? null,
  };
}

function samePrice(existing, fields) {
  const json = (value) => (value == null ? null : JSON.stringify(value));
  return (
    existing.pricingType === fields.pricingType &&
    existing.billingBasis === fields.billingBasis &&
    existing.resolution === fields.resolution &&
    existing.audio === fields.audio &&
    existing.pricePerUnitMicros === fields.pricePerUnitMicros &&
    json(existing.pricingConfig) === json(fields.pricingConfig)
  );
}

// Never emit connection strings or other secrets if a DB error surfaces.
function safeError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(
    /postgres(?:ql)?:\/\/[^\s"'<>]+/gi,
    "[redacted-connection-string]",
  );
}

async function main() {
  try {
    const modelResults = [];
    const priceResults = [];

    for (const model of MODELS) {
      const data = {
        providerKey: model.providerKey,
        modelId: model.modelId,
        displayName: model.displayName,
        capabilities: toCapabilities(model),
        isActive: true,
        updatedAt: new Date(),
      };

      const savedModel = await prisma.model.upsert({
        where: {
          providerKey_modelId: {
            providerKey: model.providerKey,
            modelId: model.modelId,
          },
        },
        create: data,
        update: data,
      });

      modelResults.push({
        model: model.displayName,
        modelId: model.modelId,
        prismaModelId: savedModel.id,
        status: "UPSERTED",
      });

      for (const [priceIndex, spec] of model.prices.entries()) {
        const now = new Date();
        const effectiveFrom = new Date(
          PRICE_EFFECTIVE_BASE.getTime() + priceIndex * 1_000,
        );
        const fields = priceFields(model, spec);

        // Check for an active price for this model/variant/tier (append-only)
        const existingActive = await prisma.modelPrice.findFirst({
          where: {
            modelId: savedModel.id,
            variantKey: spec.variantKey,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          orderBy: { effectiveFrom: "desc" },
        });

        let price;
        let status;

        if (existingActive) {
          if (samePrice(existingActive, fields)) {
            price = existingActive;
            status = "UNCHANGED";
          } else {
            // Different price - close old record and create new one (append-only)
            await prisma.modelPrice.update({
              where: { id: existingActive.id },
              data: { effectiveTo: now },
            });

            price = await prisma.modelPrice.create({
              data: {
                modelId: savedModel.id,
                variantKey: spec.variantKey,
                ...fields,
                effectiveFrom,
                effectiveTo: null,
              },
            });
            status = "UPDATED (old archived)";
          }
        } else {
          // No active price - create new
          price = await prisma.modelPrice.create({
            data: {
              modelId: savedModel.id,
              variantKey: spec.variantKey,
              ...fields,
              effectiveFrom,
              effectiveTo: null,
            },
          });
          status = "CREATED";
        }

        priceResults.push({
          model: model.displayName,
          modelId: model.modelId,
          variantKey: spec.variantKey,
          resolution: fields.resolution,
          pricingType: fields.pricingType,
          status,
          priceId: price.id,
          pricePerUnitMicros: price.pricePerUnitMicros,
          effectiveFrom: price.effectiveFrom,
        });
      }
    }

    console.log("\n=== KIE V2V Model Seed Results ===\n");
    console.log(
      `  ${"STATUS".padEnd(12)} | ${"MODEL".padEnd(32)} | ${"MODEL ID".padEnd(35)} | PRISMA MODEL ID`,
    );
    for (const r of modelResults) {
      console.log(
        `  ${r.status.padEnd(12)} | ${r.model.padEnd(32)} | ${r.modelId.padEnd(35)} | ${r.prismaModelId}`,
      );
    }

    console.log("\n=== KIE V2V Price Seed Results ===\n");
    console.log(
      `  ${"STATUS".padEnd(20)} | ${"MODEL".padEnd(32)} | ${"VARIANT".padEnd(16)} | ${"TYPE".padEnd(11)} | ${"MICROS".padStart(7)} | PRICE ID | EFFECTIVE FROM`,
    );
    for (const r of priceResults) {
      console.log(
        `  ${r.status.padEnd(20)} | ${r.model.padEnd(32)} | ${r.variantKey.padEnd(16)} | ${r.pricingType.padEnd(11)} | ${String(r.pricePerUnitMicros).padStart(7)} | ${r.priceId} | ${r.effectiveFrom.toISOString()}`,
      );
    }

    const count = (status) =>
      priceResults.filter((r) => r.status === status).length;
    console.log(
      `\nTotal: ${modelResults.length} models upserted, ${priceResults.length} price tiers processed, ${count("CREATED")} created, ${count("UPDATED (old archived)")} updated, ${count("UNCHANGED")} unchanged`,
    );

    await prisma.$disconnect();
  } catch (error) {
    console.error("Seed failed:", safeError(error));
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();
