import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  // Check existing settings
  const existing = await prisma.platformPricingSettings.findMany();
  console.log("Existing settings:", JSON.stringify(existing, null, 2));

  if (existing.length === 0) {
    // Create default pricing settings with 50% markup
    await prisma.platformPricingSettings.create({
      data: {
        creditsPerUsd: 100,
        defaultMarkupPercent: 50,
        effectiveFrom: new Date(),
        createdBy: "system",
      },
    });
    console.log("Created pricing settings with 50% markup, 100 credits/USD");
  } else {
    // Update existing to 50% markup
    await prisma.platformPricingSettings.updateMany({
      data: {
        defaultMarkupPercent: 50,
        creditsPerUsd: 100,
      },
    });
    console.log("Updated pricing settings to 50% markup, 100 credits/USD");
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});