-- AlterTable
ALTER TABLE "TemplateVersion" ADD COLUMN "customerCostMicros" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TemplateVersion" ADD COLUMN "creditCost" INTEGER NOT NULL DEFAULT 0;
