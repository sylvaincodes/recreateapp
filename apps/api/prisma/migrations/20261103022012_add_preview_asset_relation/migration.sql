-- Add previewAsset FK constraint from TemplateVersion to Asset
ALTER TABLE "TemplateVersion" ADD CONSTRAINT "TemplateVersion_previewAssetId_fkey" FOREIGN KEY ("previewAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
