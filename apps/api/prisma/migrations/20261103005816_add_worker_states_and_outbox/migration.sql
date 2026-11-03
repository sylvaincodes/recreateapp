-- Expand GenerationStatus enum
DO $$ BEGIN
  ALTER TYPE "GenerationStatus" ADD VALUE 'SUBMITTING';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE "GenerationStatus" ADD VALUE 'AMBIGUOUS_SUBMISSION';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE "GenerationStatus" ADD VALUE 'FINALIZING';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Create OutboxEventStatus enum
CREATE TYPE "OutboxEventStatus" AS ENUM ('PENDING', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "OutboxEvent" (
    "id" TEXT NOT NULL,
    "jobType" TEXT NOT NULL,
    "generationId" TEXT,
    "payload" JSON NOT NULL,
    "status" "OutboxEventStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 10,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lockedAt" TIMESTAMP(3),
    "lockedBy" TEXT,

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OutboxEvent_status_nextRunAt_idx" ON "OutboxEvent"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "OutboxEvent_lockedAt_lockedBy_idx" ON "OutboxEvent"("lockedAt", "lockedBy");

-- CreateIndex
CREATE UNIQUE INDEX "OutboxEvent_generationId_jobType_key" ON "OutboxEvent"("generationId", "jobType");

-- AlterTable: Add attempt count columns to Generation
ALTER TABLE "Generation" ADD COLUMN "attemptSubmitting" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Generation" ADD COLUMN "attemptPolling" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Generation" ADD COLUMN "attemptFinalizing" INTEGER NOT NULL DEFAULT 0;

-- Add unique constraint on outputAssetId
CREATE UNIQUE INDEX "Generation_outputAssetId_key" ON "Generation"("outputAssetId") WHERE "outputAssetId" IS NOT NULL;

-- Add unique constraint on CreditTransaction for idempotency
CREATE UNIQUE INDEX "CreditTransaction_userId_type_referenceType_referenceId_key" ON "CreditTransaction"("userId", "type", "referenceType", "referenceId") WHERE "referenceId" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_generationId_fkey" FOREIGN KEY ("generationId") REFERENCES "Generation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
