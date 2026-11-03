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

    // Create BillingPrice records for each plan
    // Note: Stripe price IDs need to be created in Stripe dashboard first.
    // These are placeholders - update with actual Stripe price IDs.
    for (const plan of plans) {
      const existing = await prisma.billingPrice.findFirst({
        where: { planId: plan.id },
      });

      if (existing) {
        console.log(`Already exists: ${plan.name} -> ${existing.providerPriceId}`);
        continue;
      }

      // Map plan names to placeholder Stripe price IDs
      // Replace these with actual Stripe price IDs after creating products in Stripe
      let stripePriceId = "price_placeholder_" + plan.name.toLowerCase();

      await prisma.billingPrice.create({
        data: {
          planId: plan.id,
          provider: "STRIPE",
          providerPriceId: stripePriceId,
          currency: "usd",
          amountCents: plan.priceCents,
          interval: plan.interval,
          isActive: true,
        },
      });
      console.log(`Created BillingPrice for plan: ${plan.name} -> ${stripePriceId}`);
    }

    // Create BillingPrice records for credit packs
    for (const pack of packs) {
      const existing = await prisma.billingPrice.findFirst({
        where: { creditPackId: pack.id },
      });

      if (existing) {
        console.log(`Already exists: ${pack.name} -> ${existing.providerPriceId}`);
        continue;
      }

      const stripePriceId = "price_pack_" + pack.credits;

      await prisma.billingPrice.create({
        data: {
          creditPackId: pack.id,
          provider: "STRIPE",
          providerPriceId: stripePriceId,
          currency: "usd",
          amountCents: pack.priceCents,
          isActive: true,
        },
      });
      console.log(`Created BillingPrice for pack: ${pack.name} -> ${stripePriceId}`);
    }

    console.log("\nDone! Update the Stripe price IDs in the BillingPrice table after creating products in Stripe.");
    await prisma.$disconnect();
  } catch (error) {
    console.error("Seed failed:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

main();