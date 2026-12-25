import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getRequestId } from "../plugins/requestId.js";
import { createGiteaActivityRuntimeLoader, isActiveRunnerJob, prioritizeRuntimeJobs, type CompactRunnerJob } from "../services/activityRuntime.js";
import { loadAutonomyRuntime } from "../services/autonomyRuntime.js";
import { evaluateRunnerClaimHealth } from "../services/runnerClaimHealth.js";
import { createAppOpsRunnerStatisticsLoader, createGiteaRunnerStatisticsFallback } from "../services/runnerStatistics.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import { apiPaths } from "@projectbrain/contracts";
import { analysisWorkerHeartbeatIsFresh } from "../services/analysisWorkerWake.js";

type ActivityItem = {
  id: string;
  type: "delivery" | "repository" | "project" | "operating-log" | "analysis" | "finding" | "runner-job" | "autonomy";
  title: string;
  description: string;
  status?: string;
  actor?: string;
  repository?: string;
  branch?: string;
  url?: string;
  createdAt: string;
};

const humanize = (value: string) => value.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const clip = (value: string, maximum = 500) => value.length <= maximum ? value : `${value.slice(0, maximum - 1)}…`;
const activityTime = (job: CompactRunnerJob) => job.completedAt ?? job.startedAt ?? job.createdAt;
const newestFirst = (items: ActivityItem[]) => items.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};

const loadDurableActivity = async (projectId: string): Promise<ActivityItem[]> => {
  const [deliveryEvents, repositoryEvents, projectEvents, operatingLogs, analysisItems, findings, workspace] = await Promise.all([
    prisma.outboxEvent.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.mcpAuditEvent.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.activityEvent.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.operatingLogEntry.findMany({ where: { projectId, deletedAt: null }, orderBy: { timestamp: "desc" }, take: 50 }),
    prisma.analysisJobItem.findMany({
      where: { projectId }, orderBy: { createdAt: "desc" }, take: 50,
      include: { job: { select: { actor: true, status: true, progressCurrent: true, progressTotal: true } } },
    }),
    prisma.repositoryFinding.findMany({
      where: { projectId }, orderBy: { updatedAt: "desc" }, take: 50,
      select: { id: true, owner: true, repository: true, title: true, message: true, status: true, updatedAt: true, issueLink: { select: { issueUrl: true } } },
    }),
    prisma.workspaceState.findUnique({ where: { projectId }, select: { notesJson: true } }),
  ]);

  const autonomyEvents = (() => {
    const events = asRecord(asRecord(workspace?.notesJson).autonomy).events;
    return Array.isArray(events) ? events.flatMap((value) => {
      const event = asRecord(value);
      if (typeof event.id !== "string" || typeof event.at !== "string" || typeof event.type !== "string" || typeof event.summary !== "string") return [];
      return [{
        id: `autonomy:${event.id}`,
        type: "autonomy" as const,
        title: clip(humanize(event.type), 180),
        description: clip(event.summary),
        status: event.type.split(".").at(-1),
        actor: typeof event.actor === "string" ? event.actor : undefined,
        createdAt: event.at,
      }];
    }) : [];
  })();

  return newestFirst([
    ...deliveryEvents.map((event) => ({
      id: `delivery:${event.id}`, type: "delivery" as const, title: clip(humanize(event.eventType), 180),
      description: `${humanize(event.aggregateType)} ${event.aggregateId}`, status: event.publishedAt ? "published" : "recorded", createdAt: event.createdAt.toISOString(),
    })),
    ...repositoryEvents.map((event) => ({
      id: `repository:${event.id}`, type: "repository" as const, title: clip(humanize(event.toolName), 180),
      description: clip([event.repository, event.branch].filter(Boolean).join(" · ") || "ProjectBrain repositoryactie"),
      status: event.outcome, actor: event.actor, repository: event.repository ?? undefined, branch: event.branch ?? undefined, createdAt: event.createdAt.toISOString(),
    })),
    ...projectEvents.map((event) => ({
      id: `project:${event.id}`, type: "project" as const, title: clip(humanize(event.eventType), 180),
      description: `${humanize(event.entityType)} ${event.entityId}`, actor: event.actor, createdAt: event.createdAt.toISOString(),
    })),
    ...operatingLogs.map((event) => ({
      id: `log:${event.id}`, type: "operating-log" as const, title: clip(event.title, 180), description: clip(event.summary),
      status: event.importance, actor: event.createdBy, createdAt: event.timestamp.toISOString(),
    })),
    ...analysisItems.map((item) => ({
      id: `analysis:${item.id}`, type: "analysis" as const, title: `Repositoryanalyse ${humanize(item.status)}`,
      description: clip(item.summary ?? `${item.owner}/${item.repository} · job ${item.job.progressCurrent}/${item.job.progressTotal}`),
      status: item.status, actor: item.job.actor, repository: `${item.owner}/${item.repository}`, branch: item.defaultBranch,
      createdAt: (item.completedAt ?? item.startedAt ?? item.createdAt).toISOString(),
    })),
    ...findings.map((finding) => ({
      id: `finding:${finding.id}`, type: "finding" as const, title: clip(finding.title, 180),
      description: clip(finding.message), status: finding.status, repository: `${finding.owner}/${finding.repository}`,
      url: finding.issueLink?.issueUrl, createdAt: finding.updatedAt.toISOString(),
    })),
    ...autonomyEvents,
  ]).slice(0, 150);
};

export const registerActivityRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const loadGiteaRuntime = createGiteaActivityRuntimeLoader(options.env);
  const loadAppOpsRunnerStatistics = createAppOpsRunnerStatisticsLoader(options.env);

  app.get("/api/portfolio/runtime", async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const [snapshot, worker, autonomy, appOpsStatistics] = await Promise.all([
      loadGiteaRuntime(),
      prisma.analysisWorkerHeartbeat.findFirst({ orderBy: { lastSeenAt: "desc" } }),
      loadAutonomyRuntime(options.env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS),
      loadAppOpsRunnerStatistics(),
    ]);
    const claimHealth = evaluateRunnerClaimHealth(snapshot, { stallSeconds: options.env.PROJECTBRAIN_RUNNER_CLAIM_STALL_SECONDS });
    const giteaStatisticsFallback = createGiteaRunnerStatisticsFallback(snapshot, {
      authoritativeProfiles: appOpsStatistics.snapshot.profiles,
    });
    return successEnvelope({
      ...snapshot,
      claimHealth,
      runnerStatistics: {
        appOps: appOpsStatistics.snapshot,
        appOpsSource: appOpsStatistics.source,
        ...(appOpsStatistics.warning ? { appOpsWarning: appOpsStatistics.warning } : {}),
        giteaFallback: giteaStatisticsFallback,
      },
      worker: worker ? { status: analysisWorkerHeartbeatIsFresh(worker.lastSeenAt) ? (worker.activeJobId ? "working" : worker.status) : "stale", activeJobId: worker.activeJobId ?? undefined, detail: worker.detail ?? undefined, lastSeenAt: worker.lastSeenAt.toISOString() } : undefined,
      autonomy,
      pollAfterMs: snapshot.counts.running || snapshot.counts.runnable || snapshot.counts.dependencyBlocked || autonomy.counts.activeProjects || autonomy.counts.claimableProjects ? 8_000 : 30_000,
    }, getRequestId(request));
  });

  app.get(apiPaths.projectActivity(), async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const { projectId } = request.params as { projectId: string };
    const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectId }, { slug: projectId }] }, select: { id: true } });
    if (!project) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", "Project not found", getRequestId(request)));
    return successEnvelope(await loadDurableActivity(project.id), getRequestId(request));
  });

  app.get(apiPaths.projectActivityRuntime(), async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const { projectId } = request.params as { projectId: string };
    const { stateVersion: requestedStateVersion } = request.query as { stateVersion?: string };
    const knownStateVersion = requestedStateVersion && /^[a-f0-9]{24}$/.test(requestedStateVersion) ? requestedStateVersion : undefined;
    const project = await prisma.project.findFirst({
      where: { deletedAt: null, OR: [{ id: projectId }, { slug: projectId }] },
      select: { id: true, giteaRepositories: { select: { owner: true, repository: true } } },
    });
    if (!project) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", "Project not found", getRequestId(request)));

    const [durableItems, giteaRuntime, worker, autonomy] = await Promise.all([
      loadDurableActivity(project.id),
      loadGiteaRuntime(),
      prisma.analysisWorkerHeartbeat.findFirst({ orderBy: { lastSeenAt: "desc" } }),
      loadAutonomyRuntime(options.env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS),
    ]);
    const claimHealth = evaluateRunnerClaimHealth(giteaRuntime, { stallSeconds: options.env.PROJECTBRAIN_RUNNER_CLAIM_STALL_SECONDS });
    const projectAutonomy = autonomy.projects.find((item) => item.projectId === project.id);
    const repositoryNames = new Set(project.giteaRepositories.map((link) => `${link.owner}/${link.repository}`.toLowerCase()));
    const projectJobs = giteaRuntime.jobs.filter((job) => job.repository && repositoryNames.has(job.repository.toLowerCase())).slice(0, 20);
    const activePortfolioJobs = giteaRuntime.jobs.filter((job) => isActiveRunnerJob(job.status)).slice(0, 12);
    const monitorJobs = prioritizeRuntimeJobs([...new Map([...projectJobs, ...activePortfolioJobs].map((job) => [job.id, {
      ...job,
      scope: job.repository && repositoryNames.has(job.repository.toLowerCase()) ? "project" as const : "portfolio" as const,
    }])).values()]).slice(0, 24);
    const runnerItems: ActivityItem[] = projectJobs.map((job) => ({
      id: `runner-job:${job.id}`,
      type: "runner-job",
      title: job.name,
      description: [job.repository, job.currentStep, job.runnerName].filter(Boolean).join(" · "),
      status: job.conclusion ?? job.status,
      repository: job.repository,
      branch: job.branch,
      url: job.url,
      createdAt: activityTime(job),
    }));
    const items = newestFirst([...durableItems, ...runnerItems]).slice(0, 150);
    const workerFresh = analysisWorkerHeartbeatIsFresh(worker?.lastSeenAt);
    const workerSnapshot = worker ? {
      status: workerFresh ? (worker.activeJobId ? "working" : worker.status) : "stale",
      instanceId: worker.instanceId,
      activeJobId: worker.activeJobId ?? undefined,
      detail: worker.detail ?? undefined,
      lastSeenAt: worker.lastSeenAt.toISOString(),
    } : undefined;
    const hasActiveWork = giteaRuntime.counts.running > 0
      || giteaRuntime.counts.runnable > 0
      || giteaRuntime.counts.dependencyBlocked > 0
      || giteaRuntime.runners.some((runner) => runner.busy)
      || Boolean(workerSnapshot?.activeJobId)
      || Boolean(projectAutonomy?.activeWorkKind)
      || Boolean(projectAutonomy?.enabled && projectAutonomy.status === "running");
    const stateVersion = createHash("sha256").update(JSON.stringify({
      items: items.map((item) => [item.id, item.status, item.createdAt]),
      gitea: giteaRuntime.stateVersion,
      runnerClaimHealth: [claimHealth.status, claimHealth.coverage.complete, claimHealth.coverage.observed, claimHealth.coverage.total, claimHealth.runnerInventoryComplete, claimHealth.counts.pollingStalled, claimHealth.counts.labelBlocked, claimHealth.counts.unknown, claimHealth.oldestWaitSeconds, claimHealth.oldestClaimableWaitSeconds],
      worker: workerSnapshot ? [workerSnapshot.status, workerSnapshot.activeJobId, workerSnapshot.detail] : undefined,
      autonomy: projectAutonomy ? [projectAutonomy.status, projectAutonomy.pendingWorkCount, projectAutonomy.activeWorkKind, projectAutonomy.blockerKind, projectAutonomy.blockerReason, autonomy.executor?.status] : undefined,
    })).digest("hex").slice(0, 24);

    const pollAfterMs = hasActiveWork ? 8_000 : 30_000;
    if (knownStateVersion === stateVersion) {
      return successEnvelope({ unchanged: true, stateVersion, pollAfterMs }, getRequestId(request));
    }
    return successEnvelope({
      items,
      runtime: {
        availability: giteaRuntime.availability,
        warning: giteaRuntime.warning,
        runners: giteaRuntime.runners,
        jobs: monitorJobs,
        activeJobCount: giteaRuntime.counts.running,
        queuedJobCount: giteaRuntime.counts.runnable,
        dependencyBlockedJobCount: giteaRuntime.counts.dependencyBlocked,
        claimHealth,
        worker: workerSnapshot,
        autonomy: { executor: autonomy.executor, executors: autonomy.executors, project: projectAutonomy },
        generatedAt: giteaRuntime.generatedAt,
      },
      stateVersion,
      pollAfterMs,
    }, getRequestId(request));
  });
};
