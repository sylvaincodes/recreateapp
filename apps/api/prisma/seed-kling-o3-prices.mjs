import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const KING_O3_PRICING = [
  {
    modelId: "fal-ai/kling-video/o3/standard/video-to-video/edit",
    displayName: "Kling O3 Standard - Video Edit",
    pricePerUnitMicros: 126_000,
  },
  {
    modelId: "fal-ai/kling-video/o3/pro/video-to-video/edit",
    displayName: "Kling O3 Pro - Video Edit",
    pricePerUnitMicros: 168_000,
  },
  {
    modelId: "fal-ai/kling-video/o3/standard/video-to-video/reference",
    displayName: "Kling O3 Standard - Video Reference",
    pricePerUnitMicros: 126_000,
  },
  {
    modelId: "fal-ai/kling-video/o3/pro/video-to-video/reference",
    displayName: "Kling O3 Pro - Video Reference",
    pricePerUnitMicros: 168_000,
  },
];

const PRICING_TYPE = "PER_SECOND";
const BILLING_BASIS = "OUTPUT";
const VARIANT_KEY = "default";
const RESOLUTION = null;
const AUDIO = null;

async function main() {
  try {
    const results = [];

    for (const spec of KING_O3_PRICING) {
      // Find the existing Model record
      const model = await prisma.model.findUnique({
        where: {
          providerKey_modelId: {
            providerKey: "FAL",
            modelId: spec.modelId,
          },
        },
      });

      if (!model) {
        console.error(
          `MODEL NOT FOUND: ${spec.displayName} (${spec.modelId}) - skipping`,
        );
        results.push({
          model: spec.displayName,
          modelId: spec.modelId,
          status: "MODEL_NOT_FOUND",
          priceId: null,
        });
        continue;
      }

      // Check for existing active price for this model/variant
      const now = new Date();
      const existingActive = await prisma.modelPrice.findFirst({
        where: {
          modelId: model.id,
          variantKey: VARIANT_KEY,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        orderBy: { effectiveFrom: "desc" },
      });

      let price;
      let status;

      if (existingActive) {
        if (existingActive.pricePerUnitMicros === spec.pricePerUnitMicros) {
          // Already correct - no change needed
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
              modelId: model.id,
              pricingType: PRICING_TYPE,
              billingBasis: BILLING_BASIS,
              resolution: RESOLUTION,
              audio: AUDIO,
              pricePerUnitMicros: spec.pricePerUnitMicros,
              pricingConfig: null,
              variantKey: VARIANT_KEY,
              effectiveFrom: now,
              effectiveTo: null,
            },
          });
          status = "UPDATED (old archived)";
        }
      } else {
        // No active price - create new
        price = await prisma.modelPrice.create({
          data: {
            modelId: model.id,
            pricingType: PRICING_TYPE,
            billingBasis: BILLING_BASIS,
            resolution: RESOLUTION,
            audio: AUDIO,
            pricePerUnitMicros: spec.pricePerUnitMicros,
            pricingConfig: null,
            variantKey: VARIANT_KEY,
            effectiveFrom: now,
            effectiveTo: null,
          },
        });
        status = "CREATED";
      }

      results.push({
        model: spec.displayName,
        modelId: spec.modelId,
        prismaModelId: model.id,
        status,
        priceId: price.id,
        effectiveFrom: price.effectiveFrom,
        pricePerUnitMicros: price.pricePerUnitMicros,
      });
    }

    console.log("\n=== Kling O3 Pricing Seed Results ===\n");
    for (const r of results) {
      console.log(
        `  ${r.status.padEnd(20)} | ${r.model.padEnd(40)} | priceId: ${r.priceId} | pricePerUnitMicros: ${r.pricePerUnitMicros} | effectiveFrom: ${r.effectiveFrom}`,
      );
    }
    console.log(
      `\nTotal: ${results.length} models processed, ${results.filter((r) => r.status === "CREATED").length} created, ${results.filter((r) => r.status === "UPDATED").length} updated, ${results.filter((r) => r.status === "UNCHANGED").length} unchanged, ${results.filter((r) => r.status === "MODEL_NOT_FOUND").length} not found`,
    );

    await prisma.$disconnect();
  } catch (error) {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();