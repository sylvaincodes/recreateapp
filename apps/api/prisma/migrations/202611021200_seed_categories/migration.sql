-- Seed categories for template classification
-- Run: npx prisma migrate deploy

INSERT INTO "Category" ("id", "slug", "name", "sortOrder", "createdAt", "updatedAt")
VALUES 
  (gen_random_uuid(), 'funny', 'Funny', 0, now(), now()),
  (gen_random_uuid(), 'cinematic', 'Cinematic', 1, now(), now()),
  (gen_random_uuid(), 'social_shorts', 'Social Shorts', 2, now(), now()),
  (gen_random_uuid(), 'anime_stylized', 'Anime & Stylized', 3, now(), now()),
  (gen_random_uuid(), 'product_commercial', 'Product & Commercial', 4, now(), now()),
  (gen_random_uuid(), 'nature_vfx', 'Nature & VFX', 5, now(), now()),
  (gen_random_uuid(), 'sci_fi_cyberpunk', 'Sci-Fi & Cyberpunk', 6, now(), now()),
  (gen_random_uuid(), 'travel_adventure', 'Travel & Adventure', 7, now(), now()),
  (gen_random_uuid(), 'family_pets', 'Family & Pets', 8, now(), now()),
  (gen_random_uuid(), 'education_tutorial', 'Education & Tutorial', 9, now(), now()),
  (gen_random_uuid(), 'holiday_seasonal', 'Holiday & Seasonal', 10, now(), now()),
  (gen_random_uuid(), 'abstract_experimental', 'Abstract & Experimental', 11, now(), now())
ON CONFLICT ("slug") DO UPDATE SET
  "name" = EXCLUDED."name",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = now();