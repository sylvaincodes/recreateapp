-- Verified metadata for uploaded images. Nullable because video/audio assets have no image dimensions.
ALTER TABLE "Asset" ADD COLUMN "width" INTEGER;
ALTER TABLE "Asset" ADD COLUMN "height" INTEGER;
ALTER TABLE "Asset" ADD COLUMN "format" TEXT;
