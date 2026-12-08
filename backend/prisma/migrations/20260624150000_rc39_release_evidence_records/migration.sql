-- AlterEnum
ALTER TYPE "EntityType" ADD VALUE 'release_evidence_record';

-- CreateTable
CREATE TABLE "ReleaseEvidenceRecord" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "slug" TEXT,
    "readableId" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'captured',
    "command" TEXT,
    "outputText" TEXT,
    "route" TEXT,
    "source" TEXT NOT NULL DEFAULT 'runtime_readiness',
    "confidence" INTEGER NOT NULL DEFAULT 100,
    "approvalState" "ApprovalState" NOT NULL DEFAULT 'approved',
    "evidenceStrength" "EvidenceStrength" NOT NULL DEFAULT 'verified',
    "verificationState" "VerificationState" NOT NULL DEFAULT 'verified',
    "metadataJson" JSONB,
    "provenanceJson" JSONB,
    "createdBy" TEXT NOT NULL DEFAULT 'api',
    "updatedBy" TEXT,
    "sourceType" TEXT NOT NULL DEFAULT 'release_evidence',
    "verifiedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReleaseEvidenceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReleaseEvidenceRecord_projectId_slug_key" ON "ReleaseEvidenceRecord"("projectId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ReleaseEvidenceRecord_projectId_readableId_key" ON "ReleaseEvidenceRecord"("projectId", "readableId");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_idx" ON "ReleaseEvidenceRecord"("projectId");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_kind_idx" ON "ReleaseEvidenceRecord"("projectId", "kind");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_status_idx" ON "ReleaseEvidenceRecord"("projectId", "status");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_capturedAt_idx" ON "ReleaseEvidenceRecord"("projectId", "capturedAt");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_verificationState_idx" ON "ReleaseEvidenceRecord"("projectId", "verificationState");

-- CreateIndex
CREATE INDEX "ReleaseEvidenceRecord_projectId_deletedAt_idx" ON "ReleaseEvidenceRecord"("projectId", "deletedAt");

-- AddForeignKey
ALTER TABLE "ReleaseEvidenceRecord" ADD CONSTRAINT "ReleaseEvidenceRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
