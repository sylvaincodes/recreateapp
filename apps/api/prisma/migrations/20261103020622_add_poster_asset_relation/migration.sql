-- Add posterAsset relation from TemplateVersion to Asset
ALTER TABLE "TemplateVersion" ADD CONSTRAINT "TemplateVersion_posterAssetId_fkey" FOREIGN KEY ("posterAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
