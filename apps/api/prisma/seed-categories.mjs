import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const categories = [
  { slug: "funny", name: "Funny", sortOrder: 0 },
  { slug: "cinematic", name: "Cinematic", sortOrder: 1 },
  { slug: "social_shorts", name: "Social Shorts", sortOrder: 2 },
  { slug: "anime_stylized", name: "Anime & Stylized", sortOrder: 3 },
  { slug: "product_commercial", name: "Product & Commercial", sortOrder: 4 },
  { slug: "nature_vfx", name: "Nature & VFX", sortOrder: 5 },
  { slug: "sci_fi_cyberpunk", name: "Sci-Fi & Cyberpunk", sortOrder: 6 },
  { slug: "travel_adventure", name: "Travel & Adventure", sortOrder: 7 },
  { slug: "family_pets", name: "Family & Pets", sortOrder: 8 },
  { slug: "education_tutorial", name: "Education & Tutorial", sortOrder: 9 },
  { slug: "holiday_seasonal", name: "Holiday & Seasonal", sortOrder: 10 },
  { slug: "abstract_experimental", name: "Abstract & Experimental", sortOrder: 11 },
];

for (const cat of categories) {
  await prisma.category.upsert({
    where: { slug: cat.slug },
    create: {
      slug: cat.slug,
      name: cat.name,
      sortOrder: cat.sortOrder,
    },
    update: {
      name: cat.name,
      sortOrder: cat.sortOrder,
    },
  });
  console.log(`Seeded category: ${cat.name}`);
}

await prisma.$disconnect();