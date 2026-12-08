import { createHash } from "node:crypto";
import { wakeAnalysisWorker } from "../services/analysisWorkerWake.js";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getGiteaClient, listLinkedRepositories, type LinkedRepository } from "../integrations/gitea/service.js";
import type { GiteaRepository } from "../integrations/gitea/types.js";
import { chooseAnalysisStrategy, type AnalysisStrategy } from "../services/analysisStrategy.js";

export type PortfolioAnalysisRequest = {
  projectIds?: string[];
  repositoryIds?: string[];
  includeBranches: boolean;
  includePullRequests: boolean;
  includeActions: boolean;
  changedPaths?: string[];
  strategy?: AnalysisStrategy;
  strategyReason?: string;
};

const TERMINAL_STATUSES = ["succeeded", "partial", "failed", "cancelled"] as const;
const MAX_REPOSITORIES = 200;
export const projectAnalysisItemScope = (projectIdOrSlug: string) => ({ OR: [{ projectId: projectIdOrSlug }, { projectSlug: projectIdOrSlug }] });

const canonicalRequest = (input: Partial<PortfolioAnalysisRequest>): PortfolioAnalysisRequest => ({
  projectIds: [...new Set((input.projectIds ?? []).map((value) => value.trim()).filter(Boolean))].sort(),
  repositoryIds: [...new Set((input.repositoryIds ?? []).map((value) => value.trim()).filter(Boolean))].sort(),
  includeBranches: input.includeBranches ?? true,
  includePullRequests: input.includePullRequests ?? true,
  includeActions: input.includeActions ?? true,
  ...(input.changedPaths?.length ? { changedPaths: [...new Set(input.changedPaths.map((value) => value.trim()).filter(Boolean))].slice(0, 200) } : {}),
  ...(input.strategy ? { strategy: input.strategy } : {}),
  ...(input.strategyReason ? { strategyReason: input.strategyReason } : {}),
});

export type AnalysisTarget = Pick<LinkedRepository, "id" | "projectId" | "projectSlug" | "projectName" | "owner" | "repository" | "fullName" | "defaultBranch" | "accessMode"> & {
  repositoryLinkId?: string;
};

const matchesRepository = (target: AnalysisTarget, request: PortfolioAnalysisRequest) => {
  return !request.repositoryIds?.length || request.repositoryIds.includes(target.id) || request.repositoryIds.includes(target.fullName);
};

export const resolveAnalysisTargets = (
  links: LinkedRepository[],
  repositories: GiteaRepository[],
  request: PortfolioAnalysisRequest,
): AnalysisTarget[] => {
  let targets: AnalysisTarget[];
  if (request.projectIds?.length) {
    targets = links
      .filter((link) => request.projectIds!.includes(link.projectId) || request.projectIds!.includes(link.projectSlug))
      .map((link) => ({ ...link, repositoryLinkId: link.id }));
  } else {
    const byFullName = new Map(links.map((link) => [link.fullName.toLowerCase(), link]));
    targets = repositories.map((repository) => {
      const link = byFullName.get(repository.full_name.toLowerCase());
      return {
        id: link?.id ?? `gitea:${repository.full_name}`,
        repositoryLinkId: link?.id,
        projectId: link?.projectId ?? "",
        projectSlug: link?.projectSlug ?? "gitea-all",
        projectName: link?.projectName ?? "Gitea portfolio",
        owner: repository.owner.login,
        repository: repository.name,
        fullName: repository.full_name,
        defaultBranch: repository.default_branch || "main",
        accessMode: link?.accessMode ?? (repository.permissions?.push || repository.permissions?.admin ? "read_write" : "read_only"),
      };
    });
  }
  return targets.filter((target) => matchesRepository(target, request)).sort((left, right) => left.fullName.localeCompare(right.fullName));
};

const jobSelection = {
  id: true,
  kind: true,
  status: true,
  actor: true,
  progressCurrent: true,
  progressTotal: true,
  summaryText: true,
  summaryJson: true,
  errorCode: true,
  cancelRequestedAt: true,
  queuedAt: true,
  startedAt: true,
  heartbeatAt: true,
  completedAt: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const serializeAnalysisJob = (job: Record<string, unknown>) => {
  const serialized = Object.fromEntries(
    Object.entries(job).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]),
  );
  const status = typeof serialized.status === "string" ? serialized.status : "unknown";
  const terminal = TERMINAL_STATUSES.includes(status as (typeof TERMINAL_STATUSES)[number]);
  const stateVersion = createHash("sha256").update(JSON.stringify({
    id: serialized.id,
    status,
    progressCurrent: serialized.progressCurrent,
    progressTotal: serialized.progressTotal,
    summaryText: serialized.summaryText,
    errorCode: serialized.errorCode,
    updatedAt: serialized.updatedAt,
  })).digest("hex").slice(0, 24);
  const nextAction = status === "succeeded"
    ? "read-results"
    : status === "partial"
      ? "read-results-and-inspect-failures"
      : status === "failed"
        ? "inspect-summary-or-restart"
        : status === "cancelled"
          ? "restart-if-needed"
          : "wait-for-change";
  return { ...serialized, stateVersion, terminal, pollAfterMs: terminal ? 0 : status === "queued" ? 5_000 : 4_000, nextAction };
};

export const createPortfolioAnalysisJob = async (
  env: AppEnv,
  actor: string,
  input: Partial<PortfolioAnalysisRequest>,
) => {
  const request = canonicalRequest(input);
  const links = await listLinkedRepositories();
  const repositories = request.projectIds?.length ? [] : await getGiteaClient(env).listRepositories();
  const targets = resolveAnalysisTargets(links, repositories, request);
  if (!targets.length) throw new Error("ANALYSIS_REPOSITORIES_NOT_FOUND");
  if (targets.length > MAX_REPOSITORIES) throw new Error("ANALYSIS_REPOSITORY_LIMIT_EXCEEDED");

  const lastFullScan = await prisma.analysisJob.findFirst({ where: { status: "succeeded", items: { some: { repositoryLinkId: { in: targets.map((target) => target.repositoryLinkId ?? target.id) } } } }, orderBy: { completedAt: "desc" }, select: { completedAt: true } });
  const analysisPlan = chooseAnalysisStrategy({ changedPaths: request.changedPaths, lastFullScanAt: lastFullScan?.completedAt?.toISOString(), budgetItems: targets.length });
  const persistedRequest = { ...request, strategy: request.strategy ?? analysisPlan.strategy, strategyReason: request.strategyReason ?? analysisPlan.reason, repositoryIds: targets.map((target) => target.id) };
  const requestHash = createHash("sha256").update(JSON.stringify(persistedRequest)).digest("hex");
  const activeDedupeKey = createHash("sha256").update(`${actor}:portfolio_health:${requestHash}`).digest("hex");
  const existing = await prisma.analysisJob.findUnique({ where: { activeDedupeKey }, select: jobSelection });
  if (existing) return { job: serializeAnalysisJob(existing), deduplicated: true };

  try {
    const job = await prisma.analysisJob.create({
      data: {
        actor,
        requestJson: persistedRequest as never,
        requestHash,
        activeDedupeKey,
        progressTotal: targets.length,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        items: {
          create: targets.map((target, sequence) => ({
            repositoryLinkId: target.repositoryLinkId,
            projectId: target.projectId || undefined,
            projectSlug: target.projectSlug,
            projectName: target.projectName,
            owner: target.owner,
            repository: target.repository,
            defaultBranch: target.defaultBranch,
            accessMode: target.accessMode,
            sequence,
          })),
        },
      },
      select: jobSelection,
    });
    wakeAnalysisWorker(env);
    return { job: serializeAnalysisJob(job), deduplicated: false };
  } catch (error) {
    const raced = await prisma.analysisJob.findUnique({ where: { activeDedupeKey }, select: jobSelection });
    if (raced) return { job: serializeAnalysisJob(raced), deduplicated: true };
    throw error;
  }
};

export const getAnalysisJob = async (actor: string, jobId: string) => {
  const job = await prisma.analysisJob.findFirst({ where: { id: jobId, actor }, select: jobSelection });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  return serializeAnalysisJob(job);
};

export const listAnalysisJobs = async (actor: string, limit = 10) => {
  const jobs = await prisma.analysisJob.findMany({
    where: { actor },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 25),
    select: jobSelection,
  });
  return jobs.map((job) => serializeAnalysisJob(job));
};

export const listProjectAnalysisJobs = async (projectId: string, limit = 10) => {
  const jobs = await prisma.analysisJob.findMany({
    where: { items: { some: projectAnalysisItemScope(projectId) } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 25),
    select: jobSelection,
  });
  return jobs.map((job) => serializeAnalysisJob(job));
};

export const getProjectAnalysisJob = async (projectId: string, jobId: string) => {
  const job = await prisma.analysisJob.findFirst({ where: { id: jobId, items: { some: projectAnalysisItemScope(projectId) } }, select: jobSelection });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  return serializeAnalysisJob(job);
};

export const getPortfolioAnalysisJob = async (jobId: string) => {
  const job = await prisma.analysisJob.findUnique({ where: { id: jobId }, select: jobSelection });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  return serializeAnalysisJob(job);
};

export const cancelAnalysisJob = async (actor: string, jobId: string) => {
  const job = await prisma.analysisJob.findFirst({ where: { id: jobId, actor }, select: { id: true, status: true } });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  if (TERMINAL_STATUSES.includes(job.status as (typeof TERMINAL_STATUSES)[number])) return getAnalysisJob(actor, jobId);
  const now = new Date();
  await prisma.$transaction([
    prisma.analysisJob.update({
      where: { id: job.id },
      data: job.status === "queued"
        ? { status: "cancelled", cancelRequestedAt: now, completedAt: now, activeDedupeKey: null, summaryText: "Analyse geannuleerd voordat de worker startte." }
        : { cancelRequestedAt: now },
    }),
    ...(job.status === "queued" ? [prisma.analysisJobItem.updateMany({ where: { jobId: job.id, status: "pending" }, data: { status: "cancelled", completedAt: now } })] : []),
  ]);
  return getAnalysisJob(actor, jobId);
};

export const cancelProjectAnalysisJob = async (projectId: string, jobId: string) => {
  const job = await prisma.analysisJob.findFirst({ where: { id: jobId, items: { some: projectAnalysisItemScope(projectId) } }, select: { id: true, actor: true } });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  return cancelAnalysisJob(job.actor, job.id);
};

export const cancelPortfolioAnalysisJob = async (jobId: string) => {
  const job = await prisma.analysisJob.findUnique({ where: { id: jobId }, select: { actor: true } });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  return cancelAnalysisJob(job.actor, jobId);
};

type AnalysisResultScope = { actor?: string; projectId?: string; portfolio?: boolean };

const getScopedAnalysisJobResults = async (
  scope: AnalysisResultScope,
  jobId: string,
  input: { cursor?: string; pageSize?: number; characterBudget?: number } = {},
) => {
  const where = scope.projectId
    ? { id: jobId, items: { some: projectAnalysisItemScope(scope.projectId) } }
    : scope.portfolio
      ? { id: jobId }
      : { id: jobId, actor: scope.actor ?? "" };
  const job = await prisma.analysisJob.findFirst({ where, select: jobSelection });
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  const cursor = Number.parseInt(input.cursor ?? "0", 10);
  if (!Number.isInteger(cursor) || cursor < 0) throw new Error("ANALYSIS_CURSOR_INVALID");
  const pageSize = Math.min(Math.max(input.pageSize ?? 5, 1), 10);
  const characterBudget = Math.min(Math.max(input.characterBudget ?? 24_000, 4_000), 32_000);
  const rows = await prisma.analysisJobItem.findMany({
    where: { jobId, ...(scope.projectId ? projectAnalysisItemScope(scope.projectId) : {}) },
    orderBy: { sequence: "asc" },
    skip: cursor,
    take: pageSize + 1,
  });

  let usedCharacters = 0;
  const items: Array<Record<string, unknown>> = [];
  for (const row of rows.slice(0, pageSize)) {
    const detail = row.detailJson && typeof row.detailJson === "object" ? row.detailJson : undefined;
    const detailCharacters = detail ? JSON.stringify(detail).length : 0;
    const includeDetail = usedCharacters + detailCharacters <= characterBudget;
    items.push({
      repositoryId: row.repositoryLinkId ?? `gitea:${row.owner}/${row.repository}`,
      projectId: row.projectId,
      projectSlug: row.projectSlug,
      projectName: row.projectName,
      repository: `${row.owner}/${row.repository}`,
      status: row.status,
      summary: row.summary,
      findingCount: row.findingCount,
      errorCode: row.errorCode,
      ...(includeDetail && detail ? { detail } : { detailTruncated: Boolean(detail) }),
    });
    if (includeDetail) usedCharacters += detailCharacters;
  }
  const consumed = items.length;
  const hasMore = rows.length > pageSize;
  return {
    job: serializeAnalysisJob(job),
    items,
    cursor: String(cursor),
    pageSize,
    characterBudget,
    usedCharacters,
    nextCursor: hasMore ? String(cursor + consumed) : undefined,
  };
};

export const getAnalysisJobResults = async (
  actor: string,
  jobId: string,
  input: { cursor?: string; pageSize?: number; characterBudget?: number } = {},
  projectId?: string,
) => getScopedAnalysisJobResults(projectId ? { projectId } : { actor }, jobId, input);

export const getProjectAnalysisJobResults = async (
  projectId: string,
  jobId: string,
  input: { cursor?: string; pageSize?: number; characterBudget?: number } = {},
) => getAnalysisJobResults("", jobId, input, projectId);

export const getPortfolioAnalysisJobResults = async (
  jobId: string,
  input: { cursor?: string; pageSize?: number; characterBudget?: number } = {},
) => getScopedAnalysisJobResults({ portfolio: true }, jobId, input);
