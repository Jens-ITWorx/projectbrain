CREATE TYPE "RepositoryRole" AS ENUM ('primary', 'frontend', 'backend', 'infra', 'docs', 'shared', 'other');
CREATE TYPE "RepositorySyncStatus" AS ENUM ('unverified', 'ready', 'degraded', 'unavailable');
CREATE TYPE "DeliveryStatus" AS ENUM ('draft', 'awaiting_approval', 'approved', 'executing', 'validating', 'pull_request_open', 'merged', 'verified', 'released', 'blocked', 'failed', 'cancelled', 'superseded');
CREATE TYPE "DeliveryChangeOperation" AS ENUM ('create', 'update', 'delete', 'rename');
CREATE TYPE "DeliveryValidationStatus" AS ENUM ('pending', 'passed', 'failed', 'skipped');
CREATE TYPE "ExternalOperationStatus" AS ENUM ('prepared', 'executing', 'succeeded', 'failed', 'unknown');

DROP INDEX IF EXISTS "GiteaRepositoryLink_projectId_key";
ALTER TABLE "GiteaRepositoryLink"
  ADD COLUMN "role" "RepositoryRole" NOT NULL DEFAULT 'primary',
  ADD COLUMN "isPrimary" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "syncStatus" "RepositorySyncStatus" NOT NULL DEFAULT 'unverified',
  ADD COLUMN "capabilitiesJson" JSONB,
  ADD COLUMN "lastSyncAt" TIMESTAMP(3);

CREATE INDEX "GiteaRepositoryLink_projectId_isPrimary_idx" ON "GiteaRepositoryLink"("projectId", "isPrimary");
CREATE INDEX "GiteaRepositoryLink_projectId_role_idx" ON "GiteaRepositoryLink"("projectId", "role");

CREATE TABLE "DeliveryPlan" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "initiativeId" TEXT,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "intent" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'normal',
  "problem" TEXT NOT NULL,
  "desiredOutcome" TEXT NOT NULL,
  "usersJson" JSONB NOT NULL DEFAULT '[]',
  "goalsJson" JSONB NOT NULL,
  "nonGoalsJson" JSONB NOT NULL DEFAULT '[]',
  "acceptanceCriteriaJson" JSONB NOT NULL,
  "implementationPlanJson" JSONB NOT NULL,
  "risksJson" JSONB NOT NULL DEFAULT '[]',
  "validationCommandsJson" JSONB NOT NULL,
  "status" "DeliveryStatus" NOT NULL DEFAULT 'awaiting_approval',
  "approvalState" "ApprovalState" NOT NULL DEFAULT 'pending',
  "approvedAt" TIMESTAMP(3),
  "approvedBy" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT NOT NULL DEFAULT 'system',
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DeliveryPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryRun" (
  "id" TEXT NOT NULL,
  "deliveryPlanId" TEXT NOT NULL,
  "repositoryLinkId" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "baseBranch" TEXT NOT NULL,
  "baseCommitSha" TEXT,
  "headSha" TEXT,
  "status" "DeliveryStatus" NOT NULL DEFAULT 'executing',
  "pullRequestNumber" INTEGER,
  "pullRequestUrl" TEXT,
  "pullRequestTitle" TEXT,
  "pullRequestState" TEXT,
  "mergeCommitSha" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "pullRequestOpenedAt" TIMESTAMP(3),
  "mergedAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdBy" TEXT NOT NULL DEFAULT 'system',
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DeliveryRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryFileChange" (
  "id" TEXT NOT NULL,
  "deliveryRunId" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "previousPath" TEXT,
  "operation" "DeliveryChangeOperation" NOT NULL,
  "beforeSha" TEXT,
  "afterSha" TEXT,
  "commitSha" TEXT,
  "actor" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeliveryFileChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryValidation" (
  "id" TEXT NOT NULL,
  "deliveryRunId" TEXT NOT NULL,
  "command" TEXT NOT NULL,
  "checkName" TEXT,
  "status" "DeliveryValidationStatus" NOT NULL DEFAULT 'pending',
  "provider" TEXT,
  "externalRunId" TEXT,
  "externalUrl" TEXT,
  "headSha" TEXT,
  "summary" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DeliveryValidation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExternalOperation" (
  "id" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "deliveryRunId" TEXT,
  "actor" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetJson" JSONB NOT NULL,
  "status" "ExternalOperationStatus" NOT NULL DEFAULT 'prepared',
  "resultJson" JSONB,
  "errorCode" TEXT,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExternalOperation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutboxEvent" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "aggregateType" TEXT NOT NULL,
  "aggregateId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "payloadJson" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "publishedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeliveryPlan_initiativeId_key" ON "DeliveryPlan"("initiativeId");
CREATE UNIQUE INDEX "DeliveryPlan_projectId_slug_key" ON "DeliveryPlan"("projectId", "slug");
CREATE INDEX "DeliveryPlan_projectId_status_idx" ON "DeliveryPlan"("projectId", "status");
CREATE INDEX "DeliveryPlan_projectId_updatedAt_idx" ON "DeliveryPlan"("projectId", "updatedAt");
CREATE UNIQUE INDEX "DeliveryRun_repositoryLinkId_branch_key" ON "DeliveryRun"("repositoryLinkId", "branch");
CREATE INDEX "DeliveryRun_deliveryPlanId_status_idx" ON "DeliveryRun"("deliveryPlanId", "status");
CREATE INDEX "DeliveryRun_pullRequestNumber_idx" ON "DeliveryRun"("pullRequestNumber");
CREATE INDEX "DeliveryFileChange_deliveryRunId_createdAt_idx" ON "DeliveryFileChange"("deliveryRunId", "createdAt");
CREATE INDEX "DeliveryFileChange_deliveryRunId_path_idx" ON "DeliveryFileChange"("deliveryRunId", "path");
CREATE INDEX "DeliveryValidation_deliveryRunId_status_idx" ON "DeliveryValidation"("deliveryRunId", "status");
CREATE INDEX "DeliveryValidation_deliveryRunId_headSha_idx" ON "DeliveryValidation"("deliveryRunId", "headSha");
CREATE UNIQUE INDEX "ExternalOperation_operationId_key" ON "ExternalOperation"("operationId");
CREATE INDEX "ExternalOperation_projectId_status_createdAt_idx" ON "ExternalOperation"("projectId", "status", "createdAt");
CREATE INDEX "ExternalOperation_deliveryRunId_createdAt_idx" ON "ExternalOperation"("deliveryRunId", "createdAt");
CREATE UNIQUE INDEX "OutboxEvent_eventId_key" ON "OutboxEvent"("eventId");
CREATE INDEX "OutboxEvent_projectId_createdAt_idx" ON "OutboxEvent"("projectId", "createdAt");
CREATE INDEX "OutboxEvent_publishedAt_createdAt_idx" ON "OutboxEvent"("publishedAt", "createdAt");

ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "Initiative"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DeliveryRun" ADD CONSTRAINT "DeliveryRun_deliveryPlanId_fkey" FOREIGN KEY ("deliveryPlanId") REFERENCES "DeliveryPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryRun" ADD CONSTRAINT "DeliveryRun_repositoryLinkId_fkey" FOREIGN KEY ("repositoryLinkId") REFERENCES "GiteaRepositoryLink"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DeliveryFileChange" ADD CONSTRAINT "DeliveryFileChange_deliveryRunId_fkey" FOREIGN KEY ("deliveryRunId") REFERENCES "DeliveryRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryValidation" ADD CONSTRAINT "DeliveryValidation_deliveryRunId_fkey" FOREIGN KEY ("deliveryRunId") REFERENCES "DeliveryRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalOperation" ADD CONSTRAINT "ExternalOperation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalOperation" ADD CONSTRAINT "ExternalOperation_deliveryRunId_fkey" FOREIGN KEY ("deliveryRunId") REFERENCES "DeliveryRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "DeliveryPlan" (
  "id", "projectId", "initiativeId", "slug", "title", "intent", "priority", "problem", "desiredOutcome",
  "usersJson", "goalsJson", "nonGoalsJson", "acceptanceCriteriaJson", "implementationPlanJson", "risksJson",
  "validationCommandsJson", "status", "approvalState", "approvedAt", "approvedBy", "createdBy", "updatedBy", "createdAt", "updatedAt"
)
SELECT
  'delivery-plan-' || substr(md5(i."id"), 1, 20), i."projectId", i."id", COALESCE(i."slug", i."id"), i."title", i."intent", i."priority",
  COALESCE(i."metadataJson"->>'problem', i."intent"), COALESCE(i."metadataJson"->>'desiredOutcome', i."intent"),
  COALESCE(i."metadataJson"->'users', '[]'::jsonb), COALESCE(i."metadataJson"->'goals', '[]'::jsonb),
  COALESCE(i."metadataJson"->'nonGoals', '[]'::jsonb), COALESCE(i."metadataJson"->'acceptanceCriteria', '[]'::jsonb),
  COALESCE(i."metadataJson"->'implementationPlan', '[]'::jsonb), COALESCE(i."metadataJson"->'risks', '[]'::jsonb),
  COALESCE(i."metadataJson"->'validationCommands', '[]'::jsonb),
  CASE COALESCE(i."metadataJson"->>'status', 'draft')
    WHEN 'ready_for_approval' THEN 'awaiting_approval'::"DeliveryStatus"
    WHEN 'approved' THEN 'approved'::"DeliveryStatus"
    WHEN 'in_progress' THEN 'executing'::"DeliveryStatus"
    WHEN 'ready_for_review' THEN 'validating'::"DeliveryStatus"
    WHEN 'completed' THEN 'pull_request_open'::"DeliveryStatus"
    WHEN 'blocked' THEN 'blocked'::"DeliveryStatus"
    ELSE 'draft'::"DeliveryStatus"
  END,
  i."approvalState", CASE WHEN i."approvalState" = 'approved' THEN i."updatedAt" ELSE NULL END,
  CASE WHEN i."approvalState" = 'approved' THEN COALESCE(i."updatedBy", 'owner') ELSE NULL END,
  i."createdBy", i."updatedBy", i."createdAt", i."updatedAt"
FROM "Initiative" i
WHERE i."sourceType" = 'chatgpt_feature_delivery' AND i."deletedAt" IS NULL
ON CONFLICT ("initiativeId") DO NOTHING;

INSERT INTO "DeliveryRun" (
  "id", "deliveryPlanId", "repositoryLinkId", "branch", "baseBranch", "headSha", "status",
  "pullRequestNumber", "pullRequestUrl", "pullRequestTitle", "pullRequestState", "startedAt", "pullRequestOpenedAt",
  "createdBy", "updatedBy", "createdAt", "updatedAt"
)
SELECT
  'delivery-run-' || substr(md5(dp."id" || l."id"), 1, 20), dp."id", l."id", i."metadataJson"->>'branch', l."defaultBranch", NULL,
  CASE COALESCE(i."metadataJson"->>'status', 'in_progress')
    WHEN 'ready_for_review' THEN 'validating'::"DeliveryStatus"
    WHEN 'completed' THEN 'pull_request_open'::"DeliveryStatus"
    ELSE 'executing'::"DeliveryStatus"
  END,
  CASE WHEN (i."metadataJson"->'pullRequest'->>'number') ~ '^[0-9]+$' THEN (i."metadataJson"->'pullRequest'->>'number')::integer ELSE NULL END,
  i."metadataJson"->'pullRequest'->>'url', i."metadataJson"->'pullRequest'->>'title',
  CASE WHEN i."metadataJson" ? 'pullRequest' THEN 'open' ELSE NULL END,
  i."updatedAt", CASE WHEN i."metadataJson" ? 'pullRequest' THEN i."updatedAt" ELSE NULL END,
  COALESCE(i."updatedBy", i."createdBy"), i."updatedBy", i."createdAt", i."updatedAt"
FROM "DeliveryPlan" dp
JOIN "Initiative" i ON i."id" = dp."initiativeId"
JOIN LATERAL (
  SELECT gl.* FROM "GiteaRepositoryLink" gl
  WHERE gl."projectId" = dp."projectId"
  ORDER BY gl."isPrimary" DESC, gl."createdAt" ASC
  LIMIT 1
) l ON true
WHERE COALESCE(i."metadataJson"->>'branch', '') <> ''
ON CONFLICT ("repositoryLinkId", "branch") DO NOTHING;
