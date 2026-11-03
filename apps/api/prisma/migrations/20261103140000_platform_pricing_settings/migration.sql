-- Platform Pricing Settings — versioned platform credit economy (append-only)
CREATE TABLE "PlatformPricingSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "creditsPerUsd" INTEGER NOT NULL DEFAULT 100,
    "defaultMarkupPercent" INTEGER NOT NULL DEFAULT 30,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Model Markup Override — optional model-specific markup overrides (append-only)
CREATE TABLE "ModelMarkupOverride" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "modelId" TEXT NOT NULL,
    "markupPercent" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ModelMarkupOverride_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "Model"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ModelMarkupOverride_modelId_effectiveFrom_key" ON "ModelMarkupOverride"("modelId", "effectiveFrom");
CREATE INDEX "ModelMarkupOverride_modelId_effectiveFrom_idx" ON "ModelMarkupOverride"("modelId", "effectiveFrom");

-- Add generation pricing snapshot columns
ALTER TABLE "Generation" ADD COLUMN "customerPriceMicros" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Generation" ADD COLUMN "creditsPerUsd" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "Generation" ADD COLUMN "markupPercent" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Generation" ADD COLUMN "pricingSnapshot" JSON;
