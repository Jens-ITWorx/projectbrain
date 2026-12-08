import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { loadEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { claimNextAnalysisJob, deleteExpiredAnalysisJobs, executeAnalysisJob, recoverStaleAnalysisJobs } from "../services/repositoryAnalysis.js";
import { createPortfolioAnalysisJob } from "../repositories/analysisJobRepository.js";
import { reconcilePortfolioRepositories } from "../services/portfolioControlPlane.js";
import { retryPendingProjectRepositoryProvisioning } from "../services/projectRepositoryProvisioning.js";
import { pruneRetainedData } from "../services/dataRetention.js";
import { nextIdleSleepMs } from "../services/analysisWorkerWake.js";

const env = loadEnv();
const pollMs = env.PROJECTBRAIN_ANALYSIS_POLL_MS;
let stopping = false;
let activeJobId: string | undefined;
let lastError: string | undefined;
const instanceId = randomUUID();
const startedAt = new Date();
let nextScheduleCheckAt = 0;
let nextOnboardingCheckAt = 0;
const SCHEDULE_CHECK_INTERVAL_MS = 5 * 60_000;
// Housekeeping (expired analysis jobs, sessions, idempotency records and opt-in
// event retention) runs shortly after start and then every six hours.
const HOUSEKEEPING_INTERVAL_MS = 6 * 60 * 60_000;
let nextHousekeepingAt = Date.now() + 5 * 60_000;

// Readers treat the heartbeat as fresh for 30 s. Writing it once per poll tick
// (every second) produced ~86k single-row UPDATEs per day while idle, so the
// row is only rewritten when the worker state changes or every 10 s.
const HEARTBEAT_WRITE_INTERVAL_MS = 10_000;
let lastHeartbeatWriteAt = 0;
let lastHeartbeatSignature = "";
const heartbeat = async (force = false) => {
  const status = lastError ? "degraded" : "ready";
  const signature = `${status}|${activeJobId ?? ""}|${lastError ?? ""}`;
  const now = Date.now();
  if (!force && signature === lastHeartbeatSignature && now - lastHeartbeatWriteAt < HEARTBEAT_WRITE_INTERVAL_MS) return;
  await prisma.analysisWorkerHeartbeat.upsert({
    where: { id: "primary" },
    create: { id: "primary", instanceId, status, activeJobId, detail: lastError, startedAt, lastSeenAt: new Date(now) },
    update: { instanceId, status, activeJobId, detail: lastError, startedAt, lastSeenAt: new Date(now) },
  });
  lastHeartbeatWriteAt = now;
  lastHeartbeatSignature = signature;
};

// Idle sleeps back off from pollMs to PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS;
// POST /wake (sent by the API when it queues a job) ends the current sleep.
let wakeCurrentSleep: (() => void) | undefined;
let wakeRequested = false;
const requestWake = () => {
  wakeRequested = true;
  wakeCurrentSleep?.();
};

const healthServer = createServer((request, response) => {
  if (request.url === "/wake" && request.method === "POST") {
    requestWake();
    response.writeHead(202).end();
    return;
  }
  if (request.url !== "/health" && request.url !== "/healthz" && request.url !== "/ready") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(lastError ? 503 : 200, { "content-type": "application/json" });
  response.end(JSON.stringify({ status: lastError ? "degraded" : "ready", component: "analysis-worker", activeJobId, lastError }));
});

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const idleSleep = (milliseconds: number) => new Promise<void>((resolve) => {
  if (wakeRequested) { wakeRequested = false; resolve(); return; }
  const timer = setTimeout(done, milliseconds);
  function done() {
    clearTimeout(timer);
    wakeCurrentSleep = undefined;
    wakeRequested = false;
    resolve();
  }
  wakeCurrentSleep = done;
});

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
  // Schedules are minute/hour granular; checking every five minutes is enough.
  nextScheduleCheckAt = Date.now() + SCHEDULE_CHECK_INTERVAL_MS;
  const active = await prisma.analysisJob.findFirst({ where: { status: { in: ["queued", "running"] } }, select: { id: true } });
  if (active) return;

  const policies = await prisma.findingAutomationPolicy.findMany({
    where: { enabled: true, scheduledAnalysis: true, project: { deletedAt: null, archivedAt: null } },
    select: { projectId: true, scheduleMinutes: true },
  });
  const projectIds = policies.map((policy) => policy.projectId);
  // One grouped query instead of loading every historical scheduler job with
  // its items; only the latest scheduled run per project matters.
  const latestScheduled = projectIds.length ? await prisma.analysisJobItem.groupBy({
    by: ["projectId"],
    where: { projectId: { in: projectIds }, job: { actor: { startsWith: "system:scheduler:" } } },
    _max: { createdAt: true },
  }) : [];
  const latestByProject = new Map<string, Date>();
  for (const row of latestScheduled) {
    if (row.projectId && row._max.createdAt) latestByProject.set(row.projectId, row._max.createdAt);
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

let idleSleepMs = pollMs / 2;
const loop = async () => {
  await recoverStaleAnalysisJobs(new Date(Date.now() - env.PROJECTBRAIN_ANALYSIS_STALE_SECONDS * 1000));
  while (!stopping) {
    try {
      lastError = undefined;
      await heartbeat();
      await schedulePortfolioAnalysisWhenDue();
      if (Date.now() >= nextHousekeepingAt) {
        nextHousekeepingAt = Date.now() + HOUSEKEEPING_INTERVAL_MS;
        await deleteExpiredAnalysisJobs();
        const pruned = await pruneRetainedData(env.PROJECTBRAIN_EVENT_RETENTION_DAYS);
        if (Object.values(pruned).some((count) => count > 0)) console.info(JSON.stringify({ event: "data_retention_completed", ...pruned }));
      }
      wakeRequested = false;
      const jobId = await claimNextAnalysisJob();
      if (!jobId) {
        idleSleepMs = nextIdleSleepMs(idleSleepMs, pollMs, env.PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS);
        await idleSleep(idleSleepMs);
        continue;
      }
      idleSleepMs = pollMs / 2;
      activeJobId = jobId;
      lastError = undefined;
      await heartbeat(true).catch(() => undefined);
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
        await heartbeat(true).catch(() => undefined);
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
