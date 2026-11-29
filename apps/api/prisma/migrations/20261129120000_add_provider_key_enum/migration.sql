-- Create the provider key enum and normalize existing rows once.
CREATE TYPE "ProviderKey" AS ENUM ('FAL', 'KIE');

UPDATE "Model"
SET "providerKey" = UPPER(BTRIM("providerKey"))
WHERE "providerKey" IS NOT NULL;

UPDATE "Generation"
SET "providerKey" = UPPER(BTRIM("providerKey"))
WHERE "providerKey" IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Model"
    WHERE "providerKey" IS NULL OR "providerKey" NOT IN ('FAL', 'KIE')
  ) OR EXISTS (
    SELECT 1
    FROM "Generation"
    WHERE "providerKey" IS NULL OR "providerKey" NOT IN ('FAL', 'KIE')
  ) THEN
    RAISE EXCEPTION 'Provider keys must normalize to FAL or KIE before enum migration';
  END IF;
END $$;

ALTER TABLE "Model"
ALTER COLUMN "providerKey" TYPE "ProviderKey"
USING "providerKey"::"ProviderKey";

ALTER TABLE "Generation"
ALTER COLUMN "providerKey" TYPE "ProviderKey"
USING "providerKey"::"ProviderKey";
