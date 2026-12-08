import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { loadEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { claimNextAnalysisJob, deleteExpiredAnalysisJobs, executeAnalysisJob, recoverStaleAnalysisJobs } from "../services/repositoryAnalysis.js";
import { createPortfolioAnalysisJob } from "../repositories/analysisJobRepository.js";
import { reconcilePortfolioRepositories } from "../services/portfolioControlPlane.js";
import { retryPendingProjectRepositoryProvisioning } from "../services/projectRepositoryProvisioning.js";

const env = loadEnv();
const pollMs = env.PROJECTBRAIN_ANALYSIS_POLL_MS;
let stopping = false;
let activeJobId: string | undefined;
let lastError: string | undefined;
const instanceId = randomUUID();
const startedAt = new Date();
let nextScheduleCheckAt = 0;
let nextOnboardingCheckAt = 0;

const heartbeat = async () => prisma.analysisWorkerHeartbeat.upsert({
  where: { id: "primary" },
  create: { id: "primary", instanceId, status: lastError ? "degraded" : "ready", activeJobId, detail: lastError, startedAt, lastSeenAt: new Date() },
  update: { instanceId, status: lastError ? "degraded" : "ready", activeJobId, detail: lastError, startedAt, lastSeenAt: new Date() },
});

const healthServer = createServer((request, response) => {
  if (request.url !== "/health" && request.url !== "/healthz" && request.url !== "/ready") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(lastError ? 503 : 200, { "content-type": "application/json" });
  response.end(JSON.stringify({ status: lastError ? "degraded" : "ready", component: "analysis-worker", activeJobId, lastError }));
});

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const schedulePortfolioAnalysisWhenDue = async () => {
  const repositorySyncConfigured = Boolean(env.PROJECTBRAIN_GITEA_URL && env.PROJECTBRAIN_GITEA_TOKEN);
  if (env.PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES && repositorySyncConfigured && Date.now() >= nextOnboardingCheckAt) {
    nextOnboardingCheckAt = Date.now() + env.PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS * 1_000;
    let reconciliationError: unknown;
    try {
      const reconciliation = await reconcilePortfolioRepositories(env, "system:portfolio-onboarding", { dryRun: false });
      if (reconciliation.onboardedCount || reconciliation.failedCount) {
        console.info(JSON.stringify({ event: "portfolio_reconciliation_completed", ...reconciliation }));
      }
    } catch (error) {
      reconciliationError = error;
    }
    const provisioning = await retryPendingProjectRepositoryProvisioning(env);
    if (provisioning.length) console.info(JSON.stringify({ event: "project_repository_provisioning_retried", results: provisioning }));
    if (reconciliationError) throw reconciliationError;
  }
  if (!env.PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES || Date.now() < nextScheduleCheckAt) return;
  nextScheduleCheckAt = Date.now() + 60_000;
  const active = await prisma.analysisJob.findFirst({ where: { status: { in: ["queued", "running"] } }, select: { id: true } });
  if (active) return;

  const policies = await prisma.findingAutomationPolicy.findMany({
    where: { enabled: true, scheduledAnalysis: true, project: { deletedAt: null, archivedAt: null } },
    select: { projectId: true, scheduleMinutes: true },
  });
  const projectIds = policies.map((policy) => policy.projectId);
  const scheduledJobs = projectIds.length ? await prisma.analysisJob.findMany({
    where: { actor: { startsWith: "system:scheduler:" }, items: { some: { projectId: { in: projectIds } } } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, items: { where: { projectId: { in: projectIds } }, select: { projectId: true } } },
  }) : [];
  const latestByProject = new Map<string, Date>();
  for (const job of scheduledJobs) {
    for (const item of job.items) {
      if (item.projectId && !latestByProject.has(item.projectId)) latestByProject.set(item.projectId, job.createdAt);
    }
  }
  const now = Date.now();
  const dueProjectIds = policies
    .filter((policy) => {
      const latest = latestByProject.get(policy.projectId);
      return !latest || now - latest.getTime() >= policy.scheduleMinutes * 60_000;
    })
    .map((policy) => policy.projectId);
  if (dueProjectIds.length) {
    await createPortfolioAnalysisJob(env, "system:scheduler:portfolio", { projectIds: dueProjectIds, includeBranches: true, includePullRequests: true, includeActions: true });
    return;
  }

  if (env.PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES) return;
  const latestDiscovery = await prisma.analysisJob.findFirst({ where: { actor: "system:scheduler:discovery" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const discoveryIntervalMs = env.PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES * 60_000;
  if (!latestDiscovery || Date.now() - latestDiscovery.createdAt.getTime() >= discoveryIntervalMs) {
    await createPortfolioAnalysisJob(env, "system:scheduler:discovery", { includeBranches: true, includePullRequests: true, includeActions: true });
  }
};

const loop = async () => {
  await recoverStaleAnalysisJobs(new Date(Date.now() - env.PROJECTBRAIN_ANALYSIS_STALE_SECONDS * 1000));
  let cleanupCounter = 0;
  while (!stopping) {
    try {
      lastError = undefined;
      await heartbeat();
      await schedulePortfolioAnalysisWhenDue();
      if (++cleanupCounter >= 300) {
        await deleteExpiredAnalysisJobs();
        cleanupCounter = 0;
      }
      const jobId = await claimNextAnalysisJob();
      if (!jobId) {
        await sleep(pollMs);
        continue;
      }
      activeJobId = jobId;
      lastError = undefined;
      try {
        await executeAnalysisJob(env, jobId, {
          repositoryConcurrency: env.PROJECTBRAIN_ANALYSIS_REPOSITORY_CONCURRENCY,
          batchSize: env.PROJECTBRAIN_ANALYSIS_BATCH_SIZE,
          timeoutSeconds: env.PROJECTBRAIN_ANALYSIS_JOB_TIMEOUT_SECONDS,
        });
      } catch (error) {
        const code = error instanceof Error ? error.message : "ANALYSIS_JOB_FAILED";
        const completedAt = new Date();
        await prisma.$transaction(async (transaction) => {
          await transaction.analysisJobItem.updateMany({
            where: { jobId, status: { in: ["pending", "running"] } },
            data: { status: "failed", errorCode: code, completedAt },
          });
          const progressCurrent = await transaction.analysisJobItem.count({
            where: { jobId, status: { in: ["succeeded", "failed", "cancelled"] } },
          });
          await transaction.analysisJob.update({
            where: { id: jobId },
            data: {
              status: "failed",
              progressCurrent,
              errorCode: code,
              summaryText: `Analysejob gestopt: ${code}.`,
              completedAt,
              heartbeatAt: completedAt,
              activeDedupeKey: null,
            },
          });
        }).catch(() => undefined);
      } finally {
        activeJobId = undefined;
        await heartbeat().catch(() => undefined);
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : "ANALYSIS_WORKER_FAILED";
      await sleep(Math.max(pollMs, 5_000));
    }
  }
};

const shutdown = async () => {
  stopping = true;
  healthServer.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

healthServer.listen(env.PROJECTBRAIN_ANALYSIS_WORKER_PORT, env.HOST, () => {
  console.info(JSON.stringify({ event: "analysis_worker_started", port: env.PROJECTBRAIN_ANALYSIS_WORKER_PORT }));
});
await loop();
