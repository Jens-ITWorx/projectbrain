CREATE TABLE "BrainstormSession" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "slug" TEXT,
  "readableId" TEXT,
  "title" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'exploring',
  "targetEntityId" TEXT,
  "targetEntityType" TEXT,
  "generatedBy" TEXT NOT NULL DEFAULT 'manual',
  "contextSummary" TEXT NOT NULL,
  "ideasJson" JSONB NOT NULL,
  "clustersJson" JSONB NOT NULL,
  "outcomesJson" JSONB NOT NULL,
  "selectedIdeaIdsJson" JSONB NOT NULL,
  "nextActionsJson" JSONB NOT NULL,
  "metadataJson" JSONB,
  "createdBy" TEXT NOT NULL DEFAULT 'api',
  "updatedBy" TEXT,
  "sourceType" TEXT NOT NULL DEFAULT 'brainstorm_cpu',
  "archivedAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BrainstormSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BrainstormSession_projectId_slug_key" ON "BrainstormSession"("projectId", "slug");
CREATE UNIQUE INDEX "BrainstormSession_projectId_readableId_key" ON "BrainstormSession"("projectId", "readableId");
CREATE INDEX "BrainstormSession_projectId_idx" ON "BrainstormSession"("projectId");
CREATE INDEX "BrainstormSession_projectId_scope_idx" ON "BrainstormSession"("projectId", "scope");
CREATE INDEX "BrainstormSession_projectId_mode_idx" ON "BrainstormSession"("projectId", "mode");
CREATE INDEX "BrainstormSession_projectId_status_idx" ON "BrainstormSession"("projectId", "status");
CREATE INDEX "BrainstormSession_projectId_targetEntityType_targetEntityId_idx" ON "BrainstormSession"("projectId", "targetEntityType", "targetEntityId");
CREATE INDEX "BrainstormSession_projectId_deletedAt_idx" ON "BrainstormSession"("projectId", "deletedAt");

ALTER TABLE "BrainstormSession" ADD CONSTRAINT "BrainstormSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
