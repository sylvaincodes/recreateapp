-- Admin-entered reference-video duration used for input billing.
ALTER TABLE "TemplateVersion" ADD COLUMN "referenceVideoDurationSec" INTEGER;

-- Backfill from the previous modelParams storage where valid.
UPDATE "TemplateVersion"
SET "referenceVideoDurationSec" = ("modelParams" ->> 'referenceVideoDurationSec')::integer
WHERE "referenceVideoDurationSec" IS NULL
  AND "modelParams" ->> 'referenceVideoDurationSec' ~ '^[1-9][0-9]*$';
