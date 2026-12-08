import {
  FindingSeverity,
  FindingStatus,
  InvestigationStatus,
  IssueSyncMode,
  PortfolioRepositoryStatus,
} from "@prisma/client";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@projectbrain/contracts";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getGiteaClient, linkRepository, listLinkedRepositories, PROJECTBRAIN_GITEA_WEBHOOK_EVENTS, recordMcpAudit } from "../integrations/gitea/service.js";
import { createProject, listProjects } from "../repositories/projectsRepository.js";
import { humanAttentionReviewWhere } from "../repositories/reviewAttentionPolicy.js";
import { loadAutonomyRuntime, type AutonomyProjectRuntime } from "./autonomyRuntime.js";

const ACTIVE_FINDING_STATUSES = [
  FindingStatus.new,
  FindingStatus.triaged,
  FindingStatus.issue_open,
  FindingStatus.investigating,
  FindingStatus.planned,
  FindingStatus.fixing,
  FindingStatus.verifying,
  FindingStatus.regressed,
] as const;

const ACTIVE_INVESTIGATION_STATUSES = [
  InvestigationStatus.collecting,
  InvestigationStatus.ready,
  InvestigationStatus.concluded,
  InvestigationStatus.planned,
  InvestigationStatus.fixing,
  InvestigationStatus.verifying,
] as const;

const WEBHOOK_ALIGNMENT_BATCH_SIZE = 10;
export const PORTFOLIO_CATALOG_CACHE_MS = 5 * 60_000;

const slugify = (value: string) => value
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "") || "project";

type ProjectRepositoryIdentity = { owner: string; repository: string };

export const summarizeDeliveryActivity = (counts: Record<string, number>) => ({
  active: (counts.executing ?? 0) + (counts.validating ?? 0),
  queued: (counts.draft ?? 0) + (counts.approved ?? 0),
  waitingExternal: counts.pull_request_open ?? 0,
  mergedAwaitingVerification: counts.merged ?? 0,
  completed: (counts.verified ?? 0) + (counts.released ?? 0),
});

// Delivery lifecycle labels are durable bookkeeping, not executor liveness.
export const summarizeLiveExecution = (projects: AutonomyProjectRuntime[], staleSeconds: number, now = Date.now()) => {
  const enabled = projects.filter((project) => project.enabled);
  const active = enabled.filter((project) => {
    const seen = Date.parse(project.executorLastSeenAt ?? "");
    const expiry = Date.parse(project.leaseExpiresAt ?? "");
    return project.status === "running" && Boolean(project.activeWorkKind)
      && Boolean(project.activeRunId) && project.activeRunId === project.executorRunId
      && project.executorStatus === "working" && Number.isFinite(seen)
      && seen <= now && seen >= now - staleSeconds * 1000 && expiry > now;
  });
  return { verifiedActiveProjects: active.length, enabledProjects: enabled.length,
    unconfirmedLeaseProjects: enabled.filter((project) => Boolean(project.activeWorkKind) && !active.includes(project)).length,
    checkedAt: new Date(now).toISOString() };
};

export const buildAutoHumanAttentionPriority = (projects: AutonomyProjectRuntime[]) => {
  const blocked = projects.filter((project) => project.enabled && (project.lifecycle === "needs_user" || project.blockerKind === "human"));
  const first = blocked[0];
  if (!first) return undefined;
  return {
    id: "auto-human-blockers",
    projectId: first.projectId,
    severity: "critical" as const,
    requiresHumanAttention: true,
    count: blocked.length,
    label: `${blocked.length} Auto Mode blokkade${blocked.length === 1 ? "" : "s"} vragen jouw aandacht`,
    description: `${first.projectName}: ${summarizeHumanBlocker(first.blockerReason)}`,
    actionLabel: "Beslissing openen",
    route: `/projects/${first.projectSlug}/attention`,
  };
};

export const canReuseProjectForRepository = (
  links: ProjectRepositoryIdentity[],
  owner: string,
  repository: string,
) => links.length === 0 || links.some((link) =>
  link.owner.toLowerCase() === owner.toLowerCase()
  && link.repository.toLowerCase() === repository.toLowerCase(),
);

export const resolvePortfolioRepositoryStatus = (linked: boolean, previous?: PortfolioRepositoryStatus) =>
  linked
    ? PortfolioRepositoryStatus.onboarded
    : previous === PortfolioRepositoryStatus.excluded
      ? PortfolioRepositoryStatus.excluded
      : PortfolioRepositoryStatus.discovered;

const serializeRepository = (row: {
  id: string;
  owner: string;
  repository: string;
  fullName?: string;
  projectId: string | null;
  description: string | null;
  defaultBranch: string;
  htmlUrl: string | null;
  private: boolean;
  archived: boolean;
  canPush: boolean;
  status: PortfolioRepositoryStatus;
  exclusionReason: string | null;
  firstSeenAt: Date;
  lastSeenAt: Date;
  onboardedAt: Date | null;
  excludedAt: Date | null;
  project?: { slug: string; name: string } | null;
}) => ({
  id: row.id,
  owner: row.owner,
  repository: row.repository,
  fullName: `${row.owner}/${row.repository}`,
  projectId: row.projectId ?? undefined,
  projectSlug: row.project?.slug,
  projectName: row.project?.name,
  description: row.description ?? undefined,
  defaultBranch: row.defaultBranch,
  htmlUrl: row.htmlUrl ?? undefined,
  private: row.private,
  archived: row.archived,
  canPush: row.canPush,
  status: row.status,
  exclusionReason: row.exclusionReason ?? undefined,
  firstSeenAt: row.firstSeenAt.toISOString(),
  lastSeenAt: row.lastSeenAt.toISOString(),
  onboardedAt: row.onboardedAt?.toISOString(),
  excludedAt: row.excludedAt?.toISOString(),
});

const readPortfolioCatalog = () => prisma.portfolioRepository.findMany({
  include: { project: { select: { slug: true, name: true } } },
  orderBy: [{ status: "asc" as const }, { owner: "asc" as const }, { repository: "asc" as const }],
});

/**
 * The command center is a read model. Re-listing and upserting every Gitea
 * repository on every page visit made the first viewport depend on a remote
 * inventory round trip. Reuse a recent durable catalog and reserve the remote
 * refresh for stale/empty state or the explicit repository-management flow.
 */
export const shouldRefreshPortfolioCatalog = (lastSeenAt?: Date, now = Date.now()) =>
  !lastSeenAt || !Number.isFinite(lastSeenAt.getTime()) || now - lastSeenAt.getTime() > PORTFOLIO_CATALOG_CACHE_MS;

export const listPortfolioProjectPins = async (ownerKey: string) =>
  (await prisma.projectPortfolioPin.findMany({
    where: { ownerKey },
    orderBy: { createdAt: "desc" },
    select: { project: { select: { slug: true } } },
  })).map((pin) => pin.project.slug);

export const setPortfolioProjectPin = async (ownerKey: string, projectIdOrSlug: string, pinned: boolean) => {
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }] }, select: { id: true, slug: true } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  if (pinned) {
    await prisma.projectPortfolioPin.upsert({
      where: { ownerKey_projectId: { ownerKey, projectId: project.id } },
      create: { ownerKey, projectId: project.id },
      update: {},
    });
  } else {
    await prisma.projectPortfolioPin.deleteMany({ where: { ownerKey, projectId: project.id } });
  }
  return { projectId: project.slug, pinned };
};

export const refreshPortfolioCatalog = async (env: AppEnv) => {
  const startedAt = new Date();
  const [repositories, links, existing] = await Promise.all([
    getGiteaClient(env).listRepositories(),
    listLinkedRepositories(),
    prisma.portfolioRepository.findMany(),
  ]);
  const linkByName = new Map(links.map((link) => [link.fullName.toLowerCase(), link]));
  const existingByName = new Map(existing.map((row) => [`${row.owner}/${row.repository}`.toLowerCase(), row]));

  for (const repository of repositories) {
    const fullName = repository.full_name.toLowerCase();
    const link = linkByName.get(fullName);
    const previous = existingByName.get(fullName);
    const nextStatus = resolvePortfolioRepositoryStatus(Boolean(link), previous?.status);
    const excluded = nextStatus === PortfolioRepositoryStatus.excluded;
    await prisma.portfolioRepository.upsert({
      where: { owner_repository: { owner: repository.owner.login, repository: repository.name } },
      create: {
        owner: repository.owner.login,
        repository: repository.name,
        projectId: link?.projectId,
        description: repository.description,
        defaultBranch: repository.default_branch || "main",
        htmlUrl: repository.html_url,
        private: repository.private,
        archived: repository.archived,
        canPush: Boolean(repository.permissions?.push || repository.permissions?.admin),
        status: nextStatus,
        lastSeenAt: startedAt,
        onboardedAt: link ? startedAt : undefined,
      },
      update: {
        projectId: link?.projectId ?? (excluded ? null : previous?.projectId),
        description: repository.description,
        defaultBranch: repository.default_branch || "main",
        htmlUrl: repository.html_url,
        private: repository.private,
        archived: repository.archived,
        canPush: Boolean(repository.permissions?.push || repository.permissions?.admin),
        status: nextStatus,
        lastSeenAt: startedAt,
        ...(link ? { onboardedAt: previous?.onboardedAt ?? startedAt, exclusionReason: null, excludedAt: null } : {}),
      },
    });
  }

  await prisma.portfolioRepository.updateMany({
    where: { lastSeenAt: { lt: startedAt }, status: { not: PortfolioRepositoryStatus.excluded } },
    data: { status: PortfolioRepositoryStatus.unavailable },
  });

  return readPortfolioCatalog();
};

export const listPortfolioRepositories = async (env: AppEnv) =>
  (await refreshPortfolioCatalog(env)).map(serializeRepository);

const getPortfolioRepositorySnapshot = async (env: AppEnv) => {
  const persisted = await readPortfolioCatalog();
  const lastSeenAt = persisted.reduce<Date | undefined>((latest, row) => !latest || row.lastSeenAt > latest ? row.lastSeenAt : latest, undefined);
  if (persisted.length && !shouldRefreshPortfolioCatalog(lastSeenAt)) {
    return { repositories: persisted.map(serializeRepository), catalogDegraded: false };
  }
  try {
    return { repositories: await listPortfolioRepositories(env), catalogDegraded: false };
  } catch {
    return { repositories: persisted.map(serializeRepository), catalogDegraded: true };
  }
};

const resolveProjectForRepository = async (row: { owner: string; repository: string; projectId: string | null; description: string | null }) => {
  if (row.projectId) {
    const project = await prisma.project.findUnique({ where: { id: row.projectId }, select: { id: true, slug: true } });
    if (project) return project;
  }
  const preferredSlug = slugify(row.repository);
  const findReusableProject = async (slug: string) => {
    const project = await prisma.project.findFirst({
      where: { slug, deletedAt: null },
      select: { id: true, slug: true, giteaRepositories: { select: { owner: true, repository: true } } },
    });
    if (!project || !canReuseProjectForRepository(project.giteaRepositories, row.owner, row.repository)) return undefined;
    return { id: project.id, slug: project.slug };
  };
  const existing = await findReusableProject(preferredSlug);
  if (existing) return existing;

  const ownerQualifiedSlug = slugify(`${row.owner}-${row.repository}`);
  const ownerQualified = await findReusableProject(ownerQualifiedSlug);
  if (ownerQualified) return ownerQualified;

  let projectSlug = preferredSlug;
  if (await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } })) projectSlug = ownerQualifiedSlug;
  let suffix = 2;
  while (await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } })) {
    projectSlug = `${ownerQualifiedSlug}-${suffix}`;
    suffix += 1;
  }
  const created = await createProject({
    id: projectSlug,
    name: row.repository,
    description: row.description?.trim() || `Centraal ProjectBrain-beheer voor ${row.owner}/${row.repository}.`,
    domain: "gitea",
    primaryGoal: `Beheer, analyseer en verbeter ${row.owner}/${row.repository} via de gecontroleerde ProjectBrain-loop.`,
    targetAudience: "Repository maintainers",
  });
  return prisma.project.findUniqueOrThrow({ where: { slug: created.id }, select: { id: true, slug: true } });
};

export type PortfolioReconcileOptions = { dryRun?: boolean; repositoryFullNames?: string[] };

export const isPortfolioManagedPolicy = (updatedBy?: string | null) =>
  !updatedBy || updatedBy === "system" || updatedBy.startsWith("system:");

const portfolioPolicyData = (env: AppEnv) => ({
  enabled: true,
  issueSyncMode: IssueSyncMode.automatic,
  minimumSeverity: FindingSeverity.critical,
  minimumOccurrences: 2,
  maxIssuesPerRun: 2,
  autoCloseResolved: true,
  autoReopenRegressed: true,
  scheduledAnalysis: true,
  scheduleMinutes: env.PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES || 1_440,
  updatedBy: "system:portfolio-control-plane",
});

const alignPortfolioFindingPolicies = async (env: AppEnv, apply: boolean) => {
  const repositories = await prisma.portfolioRepository.findMany({ where: { status: PortfolioRepositoryStatus.onboarded, projectId: { not: null } }, select: { projectId: true } });
  const projectIds = [...new Set(repositories.flatMap((row) => row.projectId ? [row.projectId] : []))];
  const policies = projectIds.length ? await prisma.findingAutomationPolicy.findMany({ where: { projectId: { in: projectIds } } }) : [];
  const policyByProject = new Map(policies.map((policy) => [policy.projectId, policy]));
  const desired = portfolioPolicyData(env);
  let policyCandidateCount = 0;
  let policyAlignedCount = 0;
  let policyPreservedCount = 0;

  for (const projectId of projectIds) {
    const current = policyByProject.get(projectId);
    if (current && !isPortfolioManagedPolicy(current.updatedBy)) { policyPreservedCount += 1; continue; }
    const alreadyAligned = current
      && current.enabled === desired.enabled
      && current.issueSyncMode === desired.issueSyncMode
      && current.minimumSeverity === desired.minimumSeverity
      && current.minimumOccurrences === desired.minimumOccurrences
      && current.maxIssuesPerRun === desired.maxIssuesPerRun
      && current.autoCloseResolved === desired.autoCloseResolved
      && current.autoReopenRegressed === desired.autoReopenRegressed
      && current.scheduledAnalysis === desired.scheduledAnalysis
      && current.scheduleMinutes === desired.scheduleMinutes;
    if (alreadyAligned) continue;
    policyCandidateCount += 1;
    if (!apply) continue;
    await prisma.findingAutomationPolicy.upsert({ where: { projectId }, create: { projectId, ...desired }, update: desired });
    policyAlignedCount += 1;
  }

  return { policyCandidateCount, policyAlignedCount, policyPreservedCount };
};

const alignPortfolioRepositoryWebhooks = async (env: AppEnv, actor: string, apply: boolean) => {
  if (!env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET || !env.PROJECTBRAIN_PUBLIC_URL) return { webhookCandidateCount: 0, webhookAlignedCount: 0, webhookFailedCount: 0, webhookRemainingCount: 0 };
  const links = await listLinkedRepositories();
  const candidates = links.filter((link) => {
    const events = Array.isArray(link.capabilities?.webhookEvents) ? link.capabilities.webhookEvents : [];
    return !link.capabilities?.webhookConfigured || PROJECTBRAIN_GITEA_WEBHOOK_EVENTS.some((event) => !events.includes(event));
  });
  if (!apply) return { webhookCandidateCount: candidates.length, webhookAlignedCount: 0, webhookFailedCount: 0, webhookRemainingCount: candidates.length };
  let webhookAlignedCount = 0;
  let webhookFailedCount = 0;
  for (const link of candidates.slice(0, WEBHOOK_ALIGNMENT_BATCH_SIZE)) {
    try {
      await linkRepository(env, link.projectId, link.fullName, link.accessMode, actor, { role: link.role, isPrimary: link.isPrimary });
      webhookAlignedCount += 1;
    } catch { webhookFailedCount += 1; }
  }
  return { webhookCandidateCount: candidates.length, webhookAlignedCount, webhookFailedCount, webhookRemainingCount: Math.max(0, candidates.length - webhookAlignedCount) };
};

export const reconcilePortfolioRepositories = async (env: AppEnv, actor: string, options: PortfolioReconcileOptions = {}) => {
  const catalog = await refreshPortfolioCatalog(env);
  const selected = new Set((options.repositoryFullNames ?? []).map((value) => value.toLowerCase()));
  const candidates = catalog.filter((row) => row.status === PortfolioRepositoryStatus.discovered && (!selected.size || selected.has(`${row.owner}/${row.repository}`.toLowerCase())));
  if (options.dryRun !== false) {
    const [policyAlignment, webhookAlignment] = await Promise.all([alignPortfolioFindingPolicies(env, false), alignPortfolioRepositoryWebhooks(env, actor, false)]);
    return {
      dryRun: true,
      candidateCount: candidates.length,
      onboardedCount: 0,
      failedCount: 0,
      ...policyAlignment,
      ...webhookAlignment,
      candidates: candidates.map((row) => ({ id: row.id, fullName: `${row.owner}/${row.repository}`, accessMode: row.canPush ? "read_write" : "read_only", action: "create_or_match_project_and_link" })),
    };
  }

  const results: Array<Record<string, unknown>> = [];
  for (const row of candidates) {
    const fullName = `${row.owner}/${row.repository}`;
    const started = Date.now();
    try {
      const project = await resolveProjectForRepository(row);
      const link = await linkRepository(env, project.id, fullName, row.canPush ? "read_write" : "read_only", actor, { role: "primary", isPrimary: true });
      await prisma.portfolioRepository.update({ where: { id: row.id }, data: { projectId: project.id, status: PortfolioRepositoryStatus.onboarded, onboardedAt: row.onboardedAt ?? new Date(), exclusionReason: null, excludedAt: null } });
      await recordMcpAudit({ projectId: project.id, actor, toolName: "portfolio.repository.onboard", repository: fullName, outcome: "succeeded", durationMs: Date.now() - started });
      results.push({ fullName, status: "onboarded", projectId: project.slug, repositoryId: link.id, accessMode: link.accessMode });
    } catch (error) {
      const code = error instanceof Error ? error.message : "PORTFOLIO_ONBOARD_FAILED";
      await recordMcpAudit({ actor, toolName: "portfolio.repository.onboard", repository: fullName, outcome: "failed", errorCode: code, durationMs: Date.now() - started }).catch(() => undefined);
      results.push({ fullName, status: "failed", errorCode: code });
    }
  }
  const [policyAlignment, webhookAlignment] = await Promise.all([alignPortfolioFindingPolicies(env, true), alignPortfolioRepositoryWebhooks(env, actor, true)]);
  return {
    dryRun: false,
    candidateCount: candidates.length,
    onboardedCount: results.filter((result) => result.status === "onboarded").length,
    failedCount: results.filter((result) => result.status === "failed").length,
    ...policyAlignment,
    ...webhookAlignment,
    results,
  };
};

export const excludePortfolioRepository = async (repositoryId: string, reason: string) => {
  const row = await prisma.portfolioRepository.findUnique({ where: { id: repositoryId } });
  if (!row) throw new Error("PORTFOLIO_REPOSITORY_NOT_FOUND");
  if (row.status === PortfolioRepositoryStatus.onboarded || row.projectId) throw new Error("PORTFOLIO_REPOSITORY_ALREADY_ONBOARDED");
  return serializeRepository(await prisma.portfolioRepository.update({ where: { id: repositoryId }, data: { status: PortfolioRepositoryStatus.excluded, exclusionReason: reason, excludedAt: new Date() } }));
};

export const restorePortfolioRepository = async (repositoryId: string) => {
  const row = await prisma.portfolioRepository.findUnique({ where: { id: repositoryId } });
  if (!row) throw new Error("PORTFOLIO_REPOSITORY_NOT_FOUND");
  return serializeRepository(await prisma.portfolioRepository.update({ where: { id: repositoryId }, data: { status: PortfolioRepositoryStatus.discovered, exclusionReason: null, excludedAt: null } }));
};

export const getPortfolioControlPlane = async (env: AppEnv, ownerKey = "owner") => {
  const [repositorySnapshot, projects, pinnedProjectIds, findingsBySeverity, findingsByStatus, openIssues, activeInvestigations, deliveriesByStatus, awaitingApprovalCount, pendingReviewCount, topReview, graphAttentionCount, topGraphAttention, latestJob, worker, topCriticalFinding, topRegression, topApproval, autonomyRuntime, signalFindings] = await Promise.all([
    getPortfolioRepositorySnapshot(env),
    listProjects(),
    listPortfolioProjectPins(ownerKey),
    prisma.repositoryFinding.groupBy({ by: ["severity"], where: { projectId: { not: null }, status: { in: [...ACTIVE_FINDING_STATUSES] } }, _count: { _all: true } }),
    prisma.repositoryFinding.groupBy({ by: ["status"], where: { projectId: { not: null } }, _count: { _all: true } }),
    prisma.giteaIssueLink.count({ where: { state: "open", finding: { projectId: { not: null } } } }),
    prisma.findingInvestigation.count({ where: { status: { in: [...ACTIVE_INVESTIGATION_STATUSES] } } }),
    prisma.deliveryPlan.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.deliveryPlan.count({ where: { status: "awaiting_approval", approvalState: "pending" } }),
    prisma.reviewQueueItem.count({ where: { ...humanAttentionReviewWhere, project: { deletedAt: null } } }),
    prisma.reviewQueueItem.findFirst({ where: { ...humanAttentionReviewWhere, project: { deletedAt: null } }, orderBy: { createdAt: "asc" }, select: { title: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.workGraphNode.count({ where: { project: { deletedAt: null }, source: { notIn: ["attention", "delivery"] }, OR: [{ executionEligibility: "needs_user" }, { blockReason: { contains: "escalat", mode: "insensitive" } }] } }),
    prisma.workGraphNode.findFirst({ where: { project: { deletedAt: null }, source: { notIn: ["attention", "delivery"] }, OR: [{ executionEligibility: "needs_user" }, { blockReason: { contains: "escalat", mode: "insensitive" } }] }, orderBy: [{ priority: "desc" }, { updatedAt: "asc" }], select: { title: true, blockReason: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.analysisJob.findFirst({ orderBy: { createdAt: "desc" }, select: { id: true, status: true, progressCurrent: true, progressTotal: true, summaryText: true, errorCode: true, createdAt: true, completedAt: true } }),
    prisma.analysisWorkerHeartbeat.findUnique({ where: { id: "primary" } }),
    prisma.repositoryFinding.findFirst({ where: { severity: FindingSeverity.critical, status: { in: [...ACTIVE_FINDING_STATUSES] }, projectId: { not: null } }, orderBy: [{ riskScore: "desc" }, { lastSeenAt: "desc" }, { id: "asc" }], select: { id: true, title: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.repositoryFinding.findFirst({ where: { status: FindingStatus.regressed, projectId: { not: null } }, orderBy: [{ riskScore: "desc" }, { lastSeenAt: "desc" }, { id: "asc" }], select: { id: true, title: true, severity: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.deliveryPlan.findFirst({ where: { status: "awaiting_approval", approvalState: "pending" }, orderBy: { createdAt: "asc" }, select: { slug: true, title: true, project: { select: { id: true, slug: true, name: true } } } }),
    loadAutonomyRuntime(env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS),
    prisma.repositoryFinding.findMany({ where: { projectId: { not: null }, status: { in: [...ACTIVE_FINDING_STATUSES] } }, take: 200, orderBy: [{ riskScore: "desc" }, { id: "asc" }], select: {
      id: true, title: true, message: true, severity: true, ruleCode: true, firstSeenAt: true, lastSeenAt: true,
      project: { select: { slug: true } },
      occurrences: { where: { observed: true }, orderBy: { createdAt: "desc" }, take: 1, select: { detailJson: true } },
    } }),
  ]);
  const { repositories, catalogDegraded } = repositorySnapshot;
  const [recentDeliveries, releaseReadyDeliveries, needsDeploymentDeliveries] = await Promise.all([
    prisma.deliveryPlan.findMany({ where: { status: { in: ["merged", "verified", "released"] } }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, title: true, status: true, updatedAt: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.deliveryPlan.findMany({ where: { status: { in: ["verified"] } }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, title: true, status: true, updatedAt: true, project: { select: { id: true, slug: true, name: true } } } }),
    prisma.deliveryPlan.findMany({ where: { status: "merged" }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, title: true, status: true, updatedAt: true, project: { select: { id: true, slug: true, name: true } } } }),
  ]);
  const repositoryCounts = Object.fromEntries(Object.values(PortfolioRepositoryStatus).map((status) => [status, repositories.filter((row) => row.status === status).length]));
  const severityCounts = Object.fromEntries(Object.values(FindingSeverity).map((severity) => [severity, findingsBySeverity.find((row) => row.severity === severity)?._count._all ?? 0]));
  const statusCounts = Object.fromEntries(Object.values(FindingStatus).map((status) => [status, findingsByStatus.find((row) => row.status === status)?._count._all ?? 0]));
  const deliveryCounts = Object.fromEntries(deliveriesByStatus.map((row) => [row.status, row._count._all]));
  const deliveryActivity = summarizeDeliveryActivity(deliveryCounts);
  const execution = summarizeLiveExecution(autonomyRuntime.projects, env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS);
  const topSignalByProject = new Map<string, { id: string; title: string; message: string; severity: string; ruleCode: string; firstSeenAt: string; lastSeenAt: string; sourceCompletedAt?: string }>();
  for (const finding of signalFindings) {
    if (!finding.project || topSignalByProject.has(finding.project.slug)) continue;
    const detail = finding.occurrences[0]?.detailJson;
    const evidence = detail && typeof detail === "object" && !Array.isArray(detail) ? detail.evidence : undefined;
    const completedAt = evidence && typeof evidence === "object" && !Array.isArray(evidence) ? evidence.completedAt : undefined;
    topSignalByProject.set(finding.project.slug, {
      id: finding.id, title: finding.title, message: finding.message, severity: finding.severity, ruleCode: finding.ruleCode,
      firstSeenAt: finding.firstSeenAt.toISOString(), lastSeenAt: finding.lastSeenAt.toISOString(),
      ...(typeof completedAt === "string" && Number.isFinite(Date.parse(completedAt)) ? { sourceCompletedAt: completedAt } : {}),
    });
  }
  const autoHumanAttention = buildAutoHumanAttentionPriority(autonomyRuntime.projects);
  const priorities = [
    ...(autoHumanAttention ? [autoHumanAttention] : []),
    ...(repositoryCounts.discovered ? [{ id: "onboard-repositories", severity: "critical" as const, requiresHumanAttention: true, count: repositoryCounts.discovered, label: `${repositoryCounts.discovered} repository(s) wachten op onboarding`, description: "Controleer de voorselectie en koppel alleen repositories die centraal beheerd moeten worden.", actionLabel: "Onboarding bekijken", route: "/portfolio?focus=onboarding" }] : []),
    ...(pendingReviewCount && topReview?.project ? [{ id: "review-queue", projectId: topReview.project.id, severity: "warning" as const, requiresHumanAttention: true, count: pendingReviewCount, label: `${pendingReviewCount} projectbeslissing(en) wachten op review`, description: `${topReview.project.name}: ${topReview.title}`, actionLabel: "Review openen", route: `/projects/${topReview.project.slug}/attention` }] : []),
    ...(graphAttentionCount && topGraphAttention?.project ? [{ id: "escalated-work", projectId: topGraphAttention.project.id, severity: "critical" as const, requiresHumanAttention: true, count: graphAttentionCount, label: `${graphAttentionCount} werkitem(s) vragen menselijke actie`, description: `${topGraphAttention.project.name}: ${summarizeHumanBlocker(topGraphAttention.blockReason ?? topGraphAttention.title)}`, actionLabel: "Aandacht openen", route: `/projects/${topGraphAttention.project.slug}/attention` }] : []),
    ...(statusCounts.regressed && topRegression?.project ? [{ id: "regressions", projectId: topRegression.project.id, severity: topRegression.severity, requiresHumanAttention: false, count: statusCounts.regressed, label: `${statusCounts.regressed} finding(s) zijn teruggekeerd`, description: `${topRegression.project.name}: ${topRegression.title}`, actionLabel: "Regressie onderzoeken", route: `/projects/${topRegression.project.slug}/findings?status=regressed&finding=${topRegression.id}` }] : []),
    ...(severityCounts.critical && topCriticalFinding?.project ? [{ id: "critical-findings", projectId: topCriticalFinding.project.id, severity: "critical" as const, requiresHumanAttention: false, count: severityCounts.critical, label: `${severityCounts.critical} kritieke finding(s) vereisen opvolging`, description: `Hoogste risico: ${topCriticalFinding.project.name} · ${topCriticalFinding.title}`, actionLabel: "Hoogste risico openen", route: `/projects/${topCriticalFinding.project.slug}/findings?severity=critical&finding=${topCriticalFinding.id}` }] : []),
    ...(awaitingApprovalCount && topApproval?.project ? [{ id: "approvals", projectId: topApproval.project.id, severity: "warning" as const, requiresHumanAttention: true, count: awaitingApprovalCount, label: `${awaitingApprovalCount} deliveryplan(nen) wachten op goedkeuring`, description: `Oudste wachtende plan: ${topApproval.project.name} · ${topApproval.title}`, actionLabel: "Plan beoordelen", route: `/projects/${topApproval.project.slug}/initiatives/${topApproval.slug}` }] : []),
  ].sort((left, right) => Number(right.requiresHumanAttention) - Number(left.requiresHumanAttention)
    || ({ critical: 0, warning: 1, info: 2 }[left.severity] - { critical: 0, warning: 1, info: 2 }[right.severity])).slice(0, 8);
  const healthyAction = { id: "portfolio-healthy", severity: "success" as const, requiresHumanAttention: false, count: 0, label: "Alles onder controle", description: "Er zijn geen urgente portfolioacties. Open een project of start desgewenst een actuele analyse.", actionLabel: "Projecten openen", route: "/projects" };
  const nextAction = priorities[0] ?? healthyAction;
  const now = new Date().toISOString();
  const workerAvailable = Boolean(worker && worker.lastSeenAt.getTime() >= Date.now() - 30_000);
  const notifications = [
    ...(catalogDegraded ? [{ id: "gitea-catalog", severity: "warning" as const, title: "Gitea-catalogus tijdelijk niet ververst", description: "ProjectBrain toont de laatst bewaarde portfoliotoestand en probeert later opnieuw.", route: "/portfolio?focus=repositories", occurredAt: now }] : []),
    ...(!workerAvailable || worker?.status === "degraded" ? [{ id: "analysis-worker", severity: "critical" as const, title: "Analyseworker vereist aandacht", description: worker?.detail ?? "De analyseworker heeft geen recente gezonde heartbeat.", route: "/portfolio?focus=analysis", occurredAt: worker?.lastSeenAt.toISOString() ?? now }] : []),
    ...(latestJob?.status === "failed" ? [{ id: `analysis-job:${latestJob.id}`, severity: "critical" as const, title: "Portfolioanalyse mislukt", description: latestJob.errorCode ?? latestJob.summaryText ?? "Open de analyse om de foutdetails te bekijken.", route: `/portfolio?analysis=${latestJob.id}`, occurredAt: latestJob.completedAt?.toISOString() ?? latestJob.createdAt.toISOString() }] : []),
    ...(latestJob?.status === "partial" ? [{ id: `analysis-job:${latestJob.id}`, severity: "warning" as const, title: "Portfolioanalyse gedeeltelijk voltooid", description: latestJob.summaryText ?? "Een deel van de repositories kon niet worden geanalyseerd. Bekijk de resultaten en foutdetails.", route: `/portfolio?analysis=${latestJob.id}`, occurredAt: latestJob.completedAt?.toISOString() ?? latestJob.createdAt.toISOString() }] : []),
    ...priorities.map((priority) => ({ id: `priority:${priority.id}`, severity: priority.severity, title: priority.label, description: priority.description, route: priority.route, occurredAt: now })),
    ...(repositoryCounts.unavailable ? [{ id: "repositories-unavailable", severity: "warning" as const, title: `${repositoryCounts.unavailable} repository(s) niet bereikbaar`, description: "Controleer Gitea-bereikbaarheid of toegangsrechten.", route: "/portfolio?focus=repositories", occurredAt: now }] : []),
  ].slice(0, 12);
  const linkedProjectSlugs = new Set(repositories.flatMap((repository) => repository.status === PortfolioRepositoryStatus.onboarded && repository.projectSlug ? [repository.projectSlug] : []));
  const autonomySections = {
    needsYou: autonomyRuntime.projects.filter((project) => project.enabled && (project.lifecycle === "needs_user" || project.blockerKind === "human")).map((project) => ({ id: `attention:${project.projectId}`, projectId: project.projectId, title: project.projectName, summary: summarizeHumanBlocker(project.blockerReason), route: `/projects/${project.projectSlug}/attention` })),
    running: autonomyRuntime.projects.filter((project) => project.enabled && project.lifecycle === "running").map((project) => ({ id: `running:${project.projectId}`, projectId: project.projectId, title: project.projectName, summary: `${project.pendingWorkCount} werkitem(s) open.`, route: `/projects/${project.projectSlug}` })),
    recovering: autonomyRuntime.projects.filter((project) => project.enabled && project.lifecycle === "recovering").map((project) => ({ id: `recovering:${project.projectId}`, projectId: project.projectId, title: project.projectName, summary: summarizeTechnicalBlocker(project.blockerReason), route: `/projects/${project.projectSlug}` })),
    stalled: autonomyRuntime.projects.filter((project) => project.enabled && project.stalled).map((project) => ({ id: `stalled:${project.projectId}`, projectId: project.projectId, title: project.projectName, summary: "Geen betekenisvolle executorvoortgang binnen de verwachte tijd.", route: `/projects/${project.projectSlug}` })),
    atRisk: priorities.filter((priority) => priority.severity === "critical" || priority.severity === "warning").map((priority) => ({ id: priority.id, projectId: priority.projectId, title: priority.label, summary: priority.description, route: priority.route })),
    recentlyDelivered: recentDeliveries.map((delivery) => ({ id: delivery.id, projectId: delivery.project.id, title: delivery.title, summary: `${delivery.project.name} · ${delivery.status}`, route: `/projects/${delivery.project.slug}/results`, updatedAt: delivery.updatedAt.toISOString() })),
    releaseReady: releaseReadyDeliveries.map((delivery) => ({ id: delivery.id, projectId: delivery.project.id, title: delivery.title, summary: `${delivery.project.name} · ${delivery.status}`, route: `/projects/${delivery.project.slug}/results`, updatedAt: delivery.updatedAt.toISOString() })),
    needsDeployment: needsDeploymentDeliveries.map((delivery) => ({ id: delivery.id, projectId: delivery.project.id, title: delivery.title, summary: `${delivery.project.name} · deployment- of runtimeverificatie ontbreekt`, route: `/projects/${delivery.project.slug}/results`, updatedAt: delivery.updatedAt.toISOString() })),
    autonomousCoverage: { enabledProjects: autonomyRuntime.counts.enabledProjects, activeProjects: autonomyRuntime.counts.activeProjects, claimableProjects: autonomyRuntime.counts.claimableProjects, blockedProjects: autonomyRuntime.counts.blockedProjects, stalledProjects: autonomyRuntime.counts.stalledProjects },
  };

  return {
    generatedAt: new Date().toISOString(),
    pinnedProjectIds,
    autoOnboardEnabled: env.PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES,
    coverage: {
      visibleRepositories: repositories.filter((row) => row.status !== PortfolioRepositoryStatus.unavailable).length,
      onboardedRepositories: repositoryCounts.onboarded,
      discoveredRepositories: repositoryCounts.discovered,
      excludedRepositories: repositoryCounts.excluded,
      unavailableRepositories: repositoryCounts.unavailable,
      coveragePercent: repositories.length ? Math.round((repositoryCounts.onboarded / repositories.length) * 100) : 100,
      projects: projects.length,
      repositoryBackedProjects: linkedProjectSlugs.size,
      standaloneProjects: Math.max(0, projects.length - linkedProjectSlugs.size),
      writableRepositories: repositories.filter((row) => row.canPush).length,
    },
    findings: { active: Object.values(severityCounts).reduce((sum, count) => sum + count, 0), bySeverity: severityCounts, byStatus: statusCounts, openIssues, activeInvestigations },
    deliveries: { byStatus: deliveryCounts, awaitingApproval: awaitingApprovalCount, ...deliveryActivity },
    execution,
    analysis: {
      workerStatus: workerAvailable ? worker!.status : "unavailable",
      activeJobId: worker?.activeJobId ?? undefined,
      latestJob: latestJob ? { ...latestJob, createdAt: latestJob.createdAt.toISOString(), completedAt: latestJob.completedAt?.toISOString() } : undefined,
    },
    nextAction,
    priorities,
    notifications,
    sections: autonomySections,
    repositories,
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      health: project.health,
      healthStatus: project.healthStatus,
      lastSync: project.lastSync,
      status: project.status,
      activeFindingCount: project.resourceCounts?.activeFindings ?? 0,
      criticalFindingCount: project.resourceCounts?.criticalFindings ?? 0,
      warningFindingCount: project.resourceCounts?.warningFindings ?? 0,
      regressedFindingCount: project.resourceCounts?.regressedFindings ?? 0,
      topSignal: topSignalByProject.get(project.id),
    })),
  };
};
