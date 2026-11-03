-- Flexible model pricing schema update
-- Replaces the legacy per-second ModelPrice with a dimensioned, versioned pricing model.
-- Preserves existing ModelPrice rows by mapping them to PER_SECOND / OUTPUT / variantKey "default".

-- Add new enums (idempotent via DO blocks)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ModelPricingType') THEN
    CREATE TYPE "ModelPricingType" AS ENUM ('PER_SECOND', 'PER_VIDEO', 'PER_MEGAPIXEL', 'PER_1K_TOKENS', 'CUSTOM');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ModelBillingBasis') THEN
    CREATE TYPE "ModelBillingBasis" AS ENUM ('OUTPUT', 'INPUT', 'INPUT_AND_OUTPUT');
  END IF;
END $$;

-- Add new columns to ModelPrice (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'pricingType'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "pricingType" "ModelPricingType" NOT NULL DEFAULT 'PER_SECOND';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'billingBasis'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "billingBasis" "ModelBillingBasis" NOT NULL DEFAULT 'OUTPUT';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'pricePerUnitMicros'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "pricePerUnitMicros" integer NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'pricingConfig'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "pricingConfig" json;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'variantKey'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "variantKey" text NOT NULL DEFAULT 'default';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'effectiveTo'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "effectiveTo" timestamp(3);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ModelPrice' AND column_name = 'updatedAt'
  ) THEN
    ALTER TABLE "ModelPrice" ADD COLUMN "updatedAt" timestamp(3) NOT NULL DEFAULT now();
  END IF;
END $$;

-- Make resolution and audio nullable
ALTER TABLE "ModelPrice" ALTER COLUMN "resolution" DROP NOT NULL;
ALTER TABLE "ModelPrice" ALTER COLUMN "audio" DROP NOT NULL;

-- Migrate existing data: map legacy pricePerMicros to pricePerUnitMicros
UPDATE "ModelPrice"
SET "pricePerUnitMicros" = COALESCE("pricePerUnitMicros", "pricePerMicros"),
    "updatedAt" = COALESCE("updatedAt", now());

-- Drop old unique constraint if it exists
ALTER TABLE "ModelPrice" DROP CONSTRAINT IF EXISTS "ModelPrice_modelId_resolution_audio_effectiveFrom_key";

-- Drop legacy column if it still exists
ALTER TABLE "ModelPrice" DROP COLUMN IF EXISTS "pricePerMicros";

-- Add new unique constraint (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ModelPrice_modelId_variantKey_effectiveFrom_key'
  ) THEN
    ALTER TABLE "ModelPrice" ADD CONSTRAINT "ModelPrice_modelId_variantKey_effectiveFrom_key" UNIQUE ("modelId", "variantKey", "effectiveFrom");
  END IF;
END $$;

-- Add new index (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'ModelPrice' AND indexname = 'ModelPrice_modelId_effectiveFrom_idx'
  ) THEN
    CREATE INDEX "ModelPrice_modelId_effectiveFrom_idx" ON "ModelPrice"("modelId", "effectiveFrom");
  END IF;
END $$;

-- Add provider cost tracking to Generation (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Generation' AND column_name = 'providerCostMicros'
  ) THEN
    ALTER TABLE "Generation" ADD COLUMN "providerCostMicros" integer NOT NULL DEFAULT 0;
  END IF;
END $$;
