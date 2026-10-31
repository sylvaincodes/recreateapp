// scripts/seed-admin.ts
// Standalone admin seeding script.
// Usage: npx tsx scripts/seed-admin.ts admin@example.com
// Refuses (non-zero exit) if no Profile exists for the given email.
// Run manually AFTER the person has signed up through Neon Auth.

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main(email: string) {
  // Use findFirst (not findUnique) because email is not the unique identifier
  // in our schema — authUserId is. Email can be looked up via findFirst.
  const profile = await prisma.profile.findFirst({
    where: { email },
  });

  if (!profile) {
    console.error(`❌ No Profile found for email: ${email}`);
    console.error("   The user must sign up through Neon Auth first so a Profile row exists.");
    process.exit(1);
  }

  const updated = await prisma.profile.update({
    where: { id: profile.id },
    data: { role: "ADMIN" },
  });

  console.log(`✅ Set role=ADMIN for profile ${updated.id} (${updated.email})`);
}

const email = process.argv[2];
if (!email) {
  console.error("Usage: npx tsx scripts/seed-admin.ts <email>");
  process.exit(1);
}

main(email)
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
