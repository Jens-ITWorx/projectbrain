import type { FastifyInstance } from "fastify";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getRequestId } from "../plugins/requestId.js";
import { successEnvelope } from "../utils/envelope.js";
import { loadAutonomyRuntime, type AutonomyRuntimeSnapshot } from "../services/autonomyRuntime.js";
import { analysisWorkerHeartbeatIsFresh } from "../services/analysisWorkerWake.js";

type ReadinessCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail" | "skip";
  detail: string;
  value?: string | number | boolean;
};

type SystemReadinessResponse = {
  status: "ready" | "degraded" | "blocked";
  service: "projectbrain-api";
  dataSource: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
  environment: AppEnv["NODE_ENV"];
  database: {
    required: boolean;
    reachable: boolean;
    provider: "postgresql";
    projectCount?: number;
    blueprintGraphCount?: number;
    migrationCount?: number;
    portfolioRepositoryCount?: number;
    linkedRepositoryCount?: number;
    error?: string;
  };
  checks: ReadinessCheck[];
  analysisWorker: {
    status: "ready" | "degraded" | "unavailable";
    activeJobId?: string;
    queuedJobs?: number;
    lastSeenAt?: string;
  };
  autonomyExecutor: {
    status: "ready" | "degraded" | "unavailable";
    connectedExecutors?: number;
    enabledProjects?: number;
    claimableProjects?: number;
    activeProjects?: number;
    pendingWorkItems?: number;
    lastSeenAt?: string;
  };
  generatedAt: string;
};

const READINESS_CACHE_MS = 10_000;

const toSafeError = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error);
};

export const registerSystemReadinessRoutes = async (
  app: FastifyInstance,
  options: { env: AppEnv },
) => {
  // Readiness runs ~10 queries and parses every project's autonomy state. The
  // UI and deploy scripts may poll it, so one snapshot is shared for a short TTL
  // and concurrent callers await the same in-flight computation.
  let cached: { data: SystemReadinessResponse; expiresAt: number } | undefined;
  let inFlight: Promise<SystemReadinessResponse> | undefined;
  app.get("/api/system/readiness", async (request) => {
    if (cached && cached.expiresAt > Date.now()) return successEnvelope(cached.data, getRequestId(request));
    inFlight ??= computeReadiness().then((data) => {
      cached = { data, expiresAt: Date.now() + READINESS_CACHE_MS };
      return data;
    }).finally(() => { inFlight = undefined; });
    return successEnvelope(await inFlight, getRequestId(request));
  });

  const computeReadiness = async (): Promise<SystemReadinessResponse> => {
    const checks: ReadinessCheck[] = [];
    const databaseRequired = options.env.PROJECTBRAIN_DATA_SOURCE === "database";
    const database = {
      required: databaseRequired,
      reachable: false,
      provider: "postgresql" as const,
      projectCount: undefined as number | undefined,
      blueprintGraphCount: undefined as number | undefined,
      migrationCount: undefined as number | undefined,
      portfolioRepositoryCount: undefined as number | undefined,
      linkedRepositoryCount: undefined as number | undefined,
      error: undefined as string | undefined,
    };
    const analysisWorker: SystemReadinessResponse["analysisWorker"] = { status: "unavailable" };
    const autonomyExecutor: SystemReadinessResponse["autonomyExecutor"] = { status: "unavailable" };

    checks.push({
      id: "data-source-mode",
      label: "Data source mode",
      status: databaseRequired ? "pass" : "warn",
      detail: databaseRequired
        ? "Backend is configured for database-backed persistence."
        : "Backend is running in fixture mode; persistence checks are informational only.",
      value: options.env.PROJECTBRAIN_DATA_SOURCE,
    });

    if (!databaseRequired) {
      checks.push({
        id: "database-connection",
        label: "Database connection",
        status: "skip",
        detail: "Skipped because PROJECTBRAIN_DATA_SOURCE is not database.",
      });
    } else {
      try {
        await prisma.$queryRaw`SELECT 1`;
        database.reachable = true;
        const [projectCount, blueprintGraphCount, migrations] = await Promise.all([
          prisma.project.count(),
          prisma.blueprintGraph.count(),
          prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`,
        ]);
        database.projectCount = projectCount;
        database.blueprintGraphCount = blueprintGraphCount;
        database.migrationCount = Number(migrations[0]?.count ?? 0);
        try {
          const [portfolioRepositoryCount, linkedRepositoryCount] = await Promise.all([
            prisma.portfolioRepository.count(),
            prisma.giteaRepositoryLink.count(),
          ]);
          database.portfolioRepositoryCount = portfolioRepositoryCount;
          database.linkedRepositoryCount = linkedRepositoryCount;
          checks.push({
            id: "portfolio-control-plane",
            label: "Portfolio control plane",
            status: portfolioRepositoryCount === linkedRepositoryCount && portfolioRepositoryCount > 0 ? "pass" : "warn",
            detail: `${linkedRepositoryCount} of ${portfolioRepositoryCount} discovered repositories are linked to ProjectBrain.`,
            value: linkedRepositoryCount,
          });
        } catch {
          checks.push({ id: "portfolio-control-plane", label: "Portfolio control plane", status: "skip", detail: "Portfolio tables are not available yet; migrations may still be applying." });
        }
        try {
          const autonomy: AutonomyRuntimeSnapshot = await loadAutonomyRuntime(options.env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS);
          const executorFresh = autonomy.counts.connectedExecutors > 0;
          // Paused Auto Mode has no executor dependency. Keep the actual heartbeat
          // and connection count untouched; readiness is not proof of connection.
          const executorRequired = autonomy.counts.enabledProjects > 0
            || autonomy.counts.claimableProjects > 0
            || autonomy.counts.activeProjects > 0
            || autonomy.counts.pendingWorkItems > 0;
          autonomyExecutor.status = !executorRequired || executorFresh ? "ready" : autonomy.executor ? "degraded" : "unavailable";
          autonomyExecutor.connectedExecutors = autonomy.counts.connectedExecutors;
          autonomyExecutor.enabledProjects = autonomy.counts.enabledProjects;
          autonomyExecutor.claimableProjects = autonomy.counts.claimableProjects;
          autonomyExecutor.activeProjects = autonomy.counts.activeProjects;
          autonomyExecutor.pendingWorkItems = autonomy.counts.pendingWorkItems;
          if (autonomy.executor) autonomyExecutor.lastSeenAt = autonomy.executor.lastSeenAt;
          checks.push({
            id: "autonomy-executor",
            label: "Autonomous execution loop",
            status: !executorRequired ? "skip" : executorFresh ? "pass" : "warn",
            detail: !executorRequired
              ? "Auto Mode has no enabled projects or pending/active work; an autonomous executor is not required. Historical heartbeat data is unchanged."
              : executorFresh
              ? `${autonomy.counts.connectedExecutors} scheduled autonomous executor(s) connected; ${autonomy.counts.activeProjects} project(s) active and ${autonomy.counts.claimableProjects} claimable.`
              : `The autonomous executor heartbeat is missing or stale; ${autonomy.counts.pendingWorkItems} pending work item(s) will remain durable but will not start automatically.`,
            value: autonomy.counts.pendingWorkItems,
          });
        } catch {
          checks.push({
            id: "autonomy-executor",
            label: "Autonomous execution loop",
            status: "skip",
            detail: "Autonomous-executor tables are not available yet; migrations may still be applying.",
          });
        }

        checks.push({
          id: "database-connection",
          label: "Database connection",
          status: "pass",
          detail: "Postgres accepted a live query through Prisma.",
        });
        checks.push({
          id: "database-seed",
          label: "Seeded project data",
          status: projectCount > 0 ? "pass" : "warn",
          detail: projectCount > 0
            ? "At least one project is available in database mode."
            : "Database is reachable but has no projects yet; run the seed command or create a project.",
          value: projectCount,
        });
        checks.push({
          id: "database-migrations",
          label: "Applied migrations",
          status: database.migrationCount > 0 ? "pass" : "warn",
          detail: database.migrationCount > 0
            ? "Prisma migrations table contains finished migrations."
            : "No finished Prisma migrations were found.",
          value: database.migrationCount,
        });
        try {
          const [worker, queuedJobs] = await Promise.all([
            prisma.analysisWorkerHeartbeat.findUnique({ where: { id: "primary" } }),
            prisma.analysisJob.count({ where: { status: "queued" } }),
          ]);
          const workerFresh = analysisWorkerHeartbeatIsFresh(worker?.lastSeenAt);
          analysisWorker.status = workerFresh && worker?.status === "ready" ? "ready" : worker ? "degraded" : "unavailable";
          analysisWorker.queuedJobs = queuedJobs;
          if (worker?.activeJobId) analysisWorker.activeJobId = worker.activeJobId;
          if (worker) analysisWorker.lastSeenAt = worker.lastSeenAt.toISOString();
          checks.push({
            id: "analysis-worker",
            label: "Repository analysis worker",
            status: workerFresh ? "pass" : "warn",
            detail: workerFresh ? "The bounded repository-analysis worker is reporting a fresh heartbeat." : "The analysis worker heartbeat is missing or stale; synchronous API and MCP reads remain available.",
            value: queuedJobs,
          });
        } catch {
          checks.push({
            id: "analysis-worker",
            label: "Repository analysis worker",
            status: "skip",
            detail: "Analysis-worker tables are not available yet; migrations may still be applying.",
          });
        }
      } catch (error) {
        database.error = toSafeError(error);
        checks.push({
          id: "database-connection",
          label: "Database connection",
          status: "fail",
          detail: database.error,
        });
      }
    }

    const hasFailure = checks.some((check) => check.status === "fail");
    const hasWarning = checks.some((check) => check.status === "warn");
    const status: SystemReadinessResponse["status"] = hasFailure ? "blocked" : hasWarning ? "degraded" : "ready";

    const data: SystemReadinessResponse = {
      status,
      service: "projectbrain-api",
      dataSource: options.env.PROJECTBRAIN_DATA_SOURCE,
      environment: options.env.NODE_ENV,
      database,
      checks,
      analysisWorker,
      autonomyExecutor,
      generatedAt: new Date().toISOString(),
    };

    return data;
  };
};
