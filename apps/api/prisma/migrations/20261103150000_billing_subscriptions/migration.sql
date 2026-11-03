-- Billing subscriptions and credit buckets migration
-- Adds subscription plans, user subscriptions, credit buckets, credit packs,
-- billing prices, daily free generation tracking, and billing webhook events.
-- Also adds isFreeEligible to Template and credit bucket fields to CreditTransaction.

-- ============================================================================
-- New enums
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BillingProvider') THEN
    CREATE TYPE "BillingProvider" AS ENUM ('STRIPE');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CreditBucketType') THEN
    CREATE TYPE "CreditBucketType" AS ENUM ('SUBSCRIPTION', 'PURCHASE');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SubscriptionStatus') THEN
    CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'CANCELED', 'PAST_DUE', 'PAUSED');
  END IF;
END $$;

-- ============================================================================
-- SubscriptionPlan
-- ============================================================================
CREATE TABLE IF NOT EXISTS "SubscriptionPlan" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL UNIQUE,
    "displayName" TEXT NOT NULL,
    "description" TEXT,
    "priceCents" INTEGER NOT NULL,
    "interval" TEXT NOT NULL,
    "intervalCount" INTEGER NOT NULL DEFAULT 1,
    "creditsPerMonth" INTEGER NOT NULL DEFAULT 0,
    "features" JSON,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- UserSubscription
-- ============================================================================
CREATE TABLE IF NOT EXISTS "UserSubscription" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "currentPeriodStart" TIMESTAMP(3) NOT NULL,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
    "creditsGrantedThisPeriod" INTEGER NOT NULL DEFAULT 0,
    "creditsUsedThisPeriod" INTEGER NOT NULL DEFAULT 0,
    "provider" "BillingProvider" NOT NULL DEFAULT 'STRIPE',
    "providerCustomerId" TEXT,
    "providerSubscriptionId" TEXT,
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "UserSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "UserSubscription_userId_status_idx" ON "UserSubscription"("userId", "status");
CREATE INDEX "UserSubscription_provider_providerCustomerId_idx" ON "UserSubscription"("provider", "providerCustomerId");

-- ============================================================================
-- CreditBucket
-- ============================================================================
CREATE TABLE IF NOT EXISTS "CreditBucket" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "type" "CreditBucketType" NOT NULL,
    "initialAmount" INTEGER NOT NULL,
    "remainingAmount" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "idempotencyKey" TEXT NOT NULL UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CreditBucket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CreditBucket_userId_type_expiresAt_idx" ON "CreditBucket"("userId", "type", "expiresAt");

-- ============================================================================
-- CreditGrant
-- ============================================================================
CREATE TABLE IF NOT EXISTS "CreditGrant" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "bucketId" TEXT,
    "credits" INTEGER NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'SUBSCRIPTION',
    "reason" TEXT,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idempotencyKey" TEXT NOT NULL UNIQUE,
    CONSTRAINT "CreditGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreditGrant_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "UserSubscription"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreditGrant_bucketId_fkey" FOREIGN KEY ("bucketId") REFERENCES "CreditBucket"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- ============================================================================
-- CreditPack
-- ============================================================================
CREATE TABLE IF NOT EXISTS "CreditPack" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- BillingPrice
-- ============================================================================
CREATE TABLE IF NOT EXISTS "BillingPrice" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "planId" TEXT,
    "creditPackId" TEXT,
    "provider" "BillingProvider" NOT NULL,
    "providerPriceId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "amountCents" INTEGER NOT NULL,
    "interval" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BillingPrice_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BillingPrice_creditPackId_fkey" FOREIGN KEY ("creditPackId") REFERENCES "CreditPack"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "BillingPrice_provider_providerPriceId_key" ON "BillingPrice"("provider", "providerPriceId");

-- ============================================================================
-- DailyFreeGeneration
-- ============================================================================
CREATE TABLE IF NOT EXISTS "DailyFreeGeneration" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "spendingMicros" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DailyFreeGeneration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DailyFreeGeneration_userId_date_key" ON "DailyFreeGeneration"("userId", "date");

-- ============================================================================
-- BillingWebhookEvent
-- ============================================================================
CREATE TABLE IF NOT EXISTS "BillingWebhookEvent" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
    "provider" "BillingProvider" NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "BillingWebhookEvent_provider_providerEventId_key" ON "BillingWebhookEvent"("provider", "providerEventId");

-- ============================================================================
-- Template.isFreeEligible
-- ============================================================================
ALTER TABLE "Template" ADD COLUMN IF NOT EXISTS "isFreeEligible" BOOLEAN NOT NULL DEFAULT false;

-- ============================================================================
-- CreditTransaction — add credit bucket fields and fix unique constraint
-- ============================================================================
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "creditType" "CreditBucketType";
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "provider" "BillingProvider";
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "providerPaymentId" TEXT;
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "providerMetadata" JSON;
ALTER TABLE "CreditTransaction" ADD COLUMN IF NOT EXISTS "allocationId" TEXT;

-- Drop old unique constraint and add new one
ALTER TABLE "CreditTransaction" DROP CONSTRAINT IF EXISTS "CreditTransaction_userId_type_referenceType_referenceId_key";
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_userId_allocationId_key" UNIQUE ("userId", "allocationId");