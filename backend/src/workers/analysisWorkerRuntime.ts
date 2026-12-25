import { randomUUID } from "node:crypto";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { claimNextAnalysisJob, deleteExpiredAnalysisJobs, executeAnalysisJob, recoverStaleAnalysisJobs } from "../services/repositoryAnalysis.js";
import { createPortfolioAnalysisJob } from "../repositories/analysisJobRepository.js";
import { reconcilePortfolioRepositories } from "../services/portfolioControlPlane.js";
import { retryPendingProjectRepositoryProvisioning } from "../services/projectRepositoryProvisioning.js";
import { pruneRetainedData } from "../services/dataRetention.js";
import { ANALYSIS_WORKER_HEARTBEAT_WRITE_MS, EMBEDDED_ANALYSIS_WORKER_HEARTBEAT_WRITE_MS, nextIdleSleepMs } from "../services/analysisWorkerWake.js";

export type AnalysisWorkerHandle = {
  /** Ends the current idle sleep so a newly queued job is claimed now. */
  wake: () => void;
  /** Stops after the current job step; resolves once the loop has exited. */
  stop: () => Promise<void>;
  status: () => { status: "ready" | "degraded"; activeJobId?: string; lastError?: string };
  /** False once the loop has exited or stop() was called. */
  isAlive: () => boolean;
};

export type AnalysisWorkerOptions = {
  /** Embedded workers are observed in-process and write the heartbeat row rarely. */
  embedded?: boolean;
  log?: (event: Record<string, unknown>) => void;
};

const SCHEDULE_CHECK_INTERVAL_MS = 5 * 60_000;
// Housekeeping (expired analysis jobs, sessions, idempotency records and opt-in
// event retention) runs shortly after start and then every six hours.
const HOUSEKEEPING_INTERVAL_MS = 6 * 60 * 60_000;

/**
 * The repository-analysis loop. It runs either as its own process
 * (workers/analysisWorker.ts) or embedded in the API process. Claims, stale-job
 * recovery, cancellation and retries live in the database, so both modes keep
 * the same crash-recovery semantics: a job whose heartbeat goes stale is
 * re-queued by the next worker start.
 */
export const startAnalysisWorker = (env: AppEnv, options: AnalysisWorkerOptions = {}): AnalysisWorkerHandle => {
  const log = options.log ?? ((event: Record<string, unknown>) => console.info(JSON.stringify(event)));
  const heartbeatWriteMs = options.embedded ? EMBEDDED_ANALYSIS_WORKER_HEARTBEAT_WRITE_MS : ANALYSIS_WORKER_HEARTBEAT_WRITE_MS;
  let loopExited = false;
  const pollMs = env.PROJECTBRAIN_ANALYSIS_POLL_MS;
  const instanceId = randomUUID();
  const startedAt = new Date();
  let stopping = false;
  let activeJobId: string | undefined;
  let lastError: string | undefined;
  let nextScheduleCheckAt = 0;
  let nextOnboardingCheckAt = 0;
  let nextHousekeepingAt = Date.now() + 5 * 60_000;

  // The heartbeat is written on state changes and otherwise on its own timer,
  // so the job poll can back off well past the readers' freshness window.
  let lastHeartbeatWriteAt = 0;
  let lastHeartbeatSignature = "";
  let heartbeatInFlight: Promise<void> | undefined;
  const heartbeat = async (force = false) => {
    const status = lastError ? "degraded" : "ready";
    const signature = `${status}|${activeJobId ?? ""}|${lastError ?? ""}`;
    const now = Date.now();
    if (!force && signature === lastHeartbeatSignature && now - lastHeartbeatWriteAt < heartbeatWriteMs) return;
    if (heartbeatInFlight) return heartbeatInFlight;
    heartbeatInFlight = (async () => {
      await prisma.analysisWorkerHeartbeat.upsert({
        where: { id: "primary" },
        create: { id: "primary", instanceId, status, activeJobId, detail: lastError, startedAt, lastSeenAt: new Date(now) },
        update: { instanceId, status, activeJobId, detail: lastError, startedAt, lastSeenAt: new Date(now) },
      });
      lastHeartbeatWriteAt = now;
      lastHeartbeatSignature = signature;
    })().finally(() => { heartbeatInFlight = undefined; });
    return heartbeatInFlight;
  };
  const heartbeatTimer = setInterval(() => { void heartbeat().catch(() => undefined); }, heartbeatWriteMs);
  heartbeatTimer.unref();

  let wakeCurrentSleep: (() => void) | undefined;
  let wakeRequested = false;
  const wake = () => {
    wakeRequested = true;
    wakeCurrentSleep?.();
  };
  const idleSleep = (milliseconds: number) => new Promise<void>((resolve) => {
    if (wakeRequested || stopping) { wakeRequested = false; resolve(); return; }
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
        if (reconciliation.onboardedCount || reconciliation.failedCount) log({ event: "portfolio_reconciliation_completed", ...reconciliation });
      } catch (error) {
        reconciliationError = error;
      }
      const provisioning = await retryPendingProjectRepositoryProvisioning(env);
      if (provisioning.length) log({ event: "project_repository_provisioning_retried", results: provisioning });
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

  const markJobFailed = async (jobId: string, code: string) => {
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
  };

  const loop = async () => {
    let idleSleepMs = pollMs / 2;
    let recovered = false;
    while (!stopping) {
      try {
        // Inside the retry loop: an embedded worker has no supervisor to
        // restart it when the database is not reachable yet at startup.
        if (!recovered) {
          await recoverStaleAnalysisJobs(new Date(Date.now() - env.PROJECTBRAIN_ANALYSIS_STALE_SECONDS * 1000));
          recovered = true;
        }
        lastError = undefined;
        await heartbeat();
        await schedulePortfolioAnalysisWhenDue();
        if (Date.now() >= nextHousekeepingAt) {
          nextHousekeepingAt = Date.now() + HOUSEKEEPING_INTERVAL_MS;
          await deleteExpiredAnalysisJobs();
          const pruned = await pruneRetainedData(env.PROJECTBRAIN_EVENT_RETENTION_DAYS);
          if (Object.values(pruned).some((count) => count > 0)) log({ event: "data_retention_completed", ...pruned });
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
        await heartbeat(true).catch(() => undefined);
        try {
          await executeAnalysisJob(env, jobId, {
            repositoryConcurrency: env.PROJECTBRAIN_ANALYSIS_REPOSITORY_CONCURRENCY,
            batchSize: env.PROJECTBRAIN_ANALYSIS_BATCH_SIZE,
            timeoutSeconds: env.PROJECTBRAIN_ANALYSIS_JOB_TIMEOUT_SECONDS,
          });
        } catch (error) {
          await markJobFailed(jobId, error instanceof Error ? error.message : "ANALYSIS_JOB_FAILED");
        } finally {
          activeJobId = undefined;
          await heartbeat(true).catch(() => undefined);
        }
      } catch (error) {
        lastError = error instanceof Error ? error.message : "ANALYSIS_WORKER_FAILED";
        await idleSleep(Math.max(pollMs, 5_000));
      }
    }
  };

  const running = loop().catch((error: unknown) => {
    lastError = error instanceof Error ? error.message : "ANALYSIS_WORKER_FAILED";
    log({ event: "analysis_worker_stopped", error: lastError });
  }).finally(() => { loopExited = true; });

  return {
    wake,
    stop: async () => {
      stopping = true;
      clearInterval(heartbeatTimer);
      wakeCurrentSleep?.();
      await running;
    },
    status: () => ({ status: lastError ? "degraded" : "ready", activeJobId, lastError }),
    isAlive: () => !stopping && !loopExited,
  };
};
