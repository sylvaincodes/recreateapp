import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  try {
    // Get existing plans
    const plans = await prisma.subscriptionPlan.findMany();
    const packs = await prisma.creditPack.findMany();

    console.log("Found plans:", plans.map(p => `${p.name} (${p.id})`));
    console.log("Found packs:", packs.map(p => `${p.name} (${p.id})`));

    // Map plan names to real Stripe test price IDs
    const planPriceIds = {
      PRO_MONTHLY: "price_1UYM8lAsutBpuWrv00kbPT6m",
      PRO_YEARLY: "price_1UYMMmAsutBpuWrvXxys7TsM",
    };

    for (const plan of plans) {
      const existing = await prisma.billingPrice.findFirst({
        where: { planId: plan.id },
      });

      if (existing) {
        console.log(`Already exists: ${plan.name} -> ${existing.providerPriceId}`);
        continue;
      }

      const stripePriceId = planPriceIds[plan.name] ?? null;

      await prisma.billingPrice.create({
        data: {
          planId: plan.id,
          provider: "STRIPE",
          providerPriceId: stripePriceId,
          currency: "usd",
          amountCents: plan.priceCents,
          interval: plan.interval,
          isActive: !!stripePriceId,
        },
      });
      console.log(`Created BillingPrice for plan: ${plan.name} -> ${stripePriceId ?? "none (inactive)"}`);
    }

    // Map credit pack credit amounts to real Stripe test price IDs
    const packPriceIds = {
      100: null, // inactive - loses money on payment fees
      500: "price_1UYN1KAsutBpuWrvGbA2oa5A",
      1000: "price_1UYN1tAsutBpuWrvjTGks254",
      2500: "price_1UYN2KAsutBpuWrvu9Gt0GXQ",
      5000: "price_1UYN2eAsutBpuWrvclJkI9W5",
    };

    for (const pack of packs) {
      const existing = await prisma.billingPrice.findFirst({
        where: { creditPackId: pack.id },
      });

      if (existing) {
        console.log(`Already exists: ${pack.name} -> ${existing.providerPriceId}`);
        continue;
      }

      const stripePriceId = packPriceIds[pack.credits] ?? null;

      await prisma.billingPrice.create({
        data: {
          creditPackId: pack.id,
          provider: "STRIPE",
          providerPriceId: stripePriceId,
          currency: "usd",
          amountCents: pack.priceCents,
          isActive: !!stripePriceId,
        },
      });
      console.log(`Created BillingPrice for pack: ${pack.name} -> ${stripePriceId ?? "none (inactive)"}`);
    }

    // Assertion: every active plan/pack must have an active BillingPrice
    // with a real (non-placeholder) price ID and matching amountCents.
    const activePlans = await prisma.subscriptionPlan.findMany({ where: { isActive: true } });
    const activePacks = await prisma.creditPack.findMany({ where: { isActive: true } });
    const allPrices = await prisma.billingPrice.findMany({ where: { isActive: true } });

    for (const plan of activePlans) {
      const bp = allPrices.find((p) => p.planId === plan.id);
      if (!bp) {
        throw new Error(`Active plan ${plan.name} has no BillingPrice`);
      }
      if (bp.providerPriceId.startsWith("price_placeholder_")) {
        throw new Error(`Active plan ${plan.name} has placeholder price ID`);
      }
      if (bp.amountCents !== plan.priceCents) {
        throw new Error(`Active plan ${plan.name} BillingPrice amountCents ${bp.amountCents} != plan priceCents ${plan.priceCents}`);
      }
    }

    for (const pack of activePacks) {
      const bp = allPrices.find((p) => p.creditPackId === pack.id);
      if (!bp) {
        throw new Error(`Active credit pack ${pack.name} has no BillingPrice`);
      }
      if (bp.providerPriceId.startsWith("price_placeholder_") || bp.providerPriceId.startsWith("price_pack_")) {
        throw new Error(`Active credit pack ${pack.name} has placeholder price ID`);
      }
      if (bp.amountCents !== pack.priceCents) {
        throw new Error(`Active credit pack ${pack.name} BillingPrice amountCents ${bp.amountCents} != pack priceCents ${pack.priceCents}`);
      }
    }

    console.log("\nBilling price seeding complete and validated.");
    await prisma.$disconnect();
  } catch (error) {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();