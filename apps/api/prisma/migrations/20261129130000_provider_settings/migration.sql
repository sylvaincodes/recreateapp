-- Provider settings and idempotent spend reservations.
CREATE TYPE "ReservationState" AS ENUM ('RESERVED', 'SETTLED', 'RELEASED');

CREATE TABLE "ProviderConfig" (
    "provider" "ProviderKey" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "dailySpendCapMicros" BIGINT NOT NULL,
    "disabledReason" TEXT,
    "disabledAt" TIMESTAMP(3),
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderConfig_pkey" PRIMARY KEY ("provider")
);

-- One row per provider key. FAL starts enabled with a $100/day cap; KIE is disabled.
INSERT INTO "ProviderConfig" (
    "provider",
    "enabled",
    "dailySpendCapMicros",
    "disabledReason",
    "disabledAt",
    "updatedBy",
    "updatedAt"
)
VALUES
    ('FAL', true, 100000000, NULL, NULL, NULL, NOW()),
    ('KIE', false, 0, 'Not enabled', NOW(), NULL, NOW())
ON CONFLICT ("provider") DO NOTHING;

CREATE TABLE "ProviderSpendReservation" (
    "id" TEXT NOT NULL,
    "generationId" TEXT NOT NULL,
    "provider" "ProviderKey" NOT NULL,
    "reservedMicros" BIGINT NOT NULL,
    "settledMicros" BIGINT,
    "state" "ReservationState" NOT NULL DEFAULT 'RESERVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "settledAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    CONSTRAINT "ProviderSpendReservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProviderSpendReservation_generationId_key"
    ON "ProviderSpendReservation" ("generationId");

CREATE INDEX "ProviderSpendReservation_provider_state_createdAt_idx"
    ON "ProviderSpendReservation" ("provider", "state", "createdAt");
