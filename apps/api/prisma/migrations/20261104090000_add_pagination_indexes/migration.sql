-- Pagination indexes for cursor-based list queries.

CREATE INDEX "Generation_userId_status_createdAt_idx" ON "Generation"("userId", "status", "createdAt");
CREATE INDEX "Generation_createdAt_id_idx" ON "Generation"("createdAt", "id");
CREATE INDEX "Template_createdAt_id_idx" ON "Template"("createdAt", "id");
CREATE INDEX "Template_categoryId_createdAt_idx" ON "Template"("categoryId", "createdAt");
