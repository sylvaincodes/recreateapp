import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const plans = [
  {
    name: "FREE",
    displayName: "Free",
    description: "Free forever - 1 free generation per day on selected templates",
    priceCents: 0,
    interval: "NONE",
    intervalCount: 1,
    creditsPerMonth: 0,
    features: JSON.stringify([
      "1 free generation per day",
      "Access to selected free templates",
      "Limited low-cost AI models",
      "Standard processing queue",
      "Watermarked exports",
      "Basic generation settings",
    ]),
    isActive: true,
    isPublic: true,
    sortOrder: 1,
  },
  {
    name: "PRO_MONTHLY",
    displayName: "Pro Monthly",
    description: "$9.99/month - 800 credits/month",
    priceCents: 999,
    interval: "MONTH",
    intervalCount: 1,
    creditsPerMonth: 1100,
    features: JSON.stringify([
      "800 credits per month",
      "Access to all free and paid templates",
      "Access to premium AI models",
      "Watermark-free exports",
      "Priority generation queue",
      "More generation settings",
      "Commercial usage rights",
      "Ability to purchase additional credits",
    ]),
    isActive: true,
    isPublic: true,
    sortOrder: 2,
  },
  {
    name: "PRO_YEARLY",
    displayName: "Pro Yearly",
    description: "$99/year - 800 credits/month",
    priceCents: 9900,
    interval: "YEAR",
    intervalCount: 1,
    creditsPerMonth: 1000,
    features: JSON.stringify([
      "All Pro features",
      "800 credits granted monthly",
      "Annual billing discount (~17% off)",
      "Ability to purchase additional credits",
    ]),
    isActive: false,
    isPublic: false,
    sortOrder: 3,
  },
];

const creditPacks = [
  { name: "100 Credits", credits: 100, priceCents: 100, sortOrder: 1 },
  { name: "500 Credits", credits: 500, priceCents: 500, sortOrder: 2 },
  { name: "1,000 Credits", credits: 1000, priceCents: 1000, sortOrder: 3 },
  { name: "2,500 Credits", credits: 2500, priceCents: 2500, sortOrder: 4 },
  { name: "5,000 Credits", credits: 5000, priceCents: 5000, sortOrder: 5 },
];

async function main() {
  try {
    console.log("Seeding subscription plans...");
    for (const plan of plans) {
      const existing = await prisma.subscriptionPlan.findUnique({
        where: { name: plan.name },
      });
      if (existing) {
        await prisma.subscriptionPlan.update({
          where: { id: existing.id },
          data: {
            displayName: plan.displayName,
            description: plan.description,
            priceCents: plan.priceCents,
            interval: plan.interval,
            intervalCount: plan.intervalCount,
            creditsPerMonth: plan.creditsPerMonth,
            features: plan.features,
            isActive: plan.isActive,
            isPublic: plan.isPublic,
            sortOrder: plan.sortOrder,
          },
        });
        console.log(`Updated plan: ${plan.name}`);
      } else {
        await prisma.subscriptionPlan.create({
          data: plan,
        });
        console.log(`Created plan: ${plan.name}`);
      }
    }

    console.log("\nSeeding credit packs...");
    for (const pack of creditPacks) {
      const existing = await prisma.creditPack.findFirst({
        where: { name: pack.name },
      });
      if (existing) {
        await prisma.creditPack.update({
          where: { id: existing.id },
          data: {
            credits: pack.credits,
            priceCents: pack.priceCents,
            isActive: pack.isActive,
            sortOrder: pack.sortOrder,
          },
        });
        console.log(`Updated credit pack: ${pack.name}`);
      } else {
        await prisma.creditPack.create({
          data: pack,
        });
        console.log(`Created credit pack: ${pack.name}`);
      }
    }

    console.log("\nSeeding complete!");
    await prisma.$disconnect();
  } catch (error) {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();