import { prisma } from "../db/prisma.js";
import { normalizeAutonomyState, type AutonomyState } from "../repositories/autonomyRepository.js";
import type { CanonicalLifecycle } from "@projectbrain/contracts";
import { canonicalLifecycleFromAutonomy } from "./canonicalLifecycle.js";

export type AutonomyExecutorStatus = "idle" | "working" | "degraded";

// Give an owning run a small grace period after its configured run budget. This
// prevents an abandoned short run from holding ownership for the global maximum.
export const AUTONOMY_HEARTBEAT_GRACE_MS = 5 * 60 * 1_000;
export const DEFAULT_AUTONOMY_HEARTBEAT_TAKEOVER_AFTER_MS = 55 * 60 * 1_000;

type AutonomyHeartbeatInput = {
  instanceId: string;
  runId?: string;
  status: AutonomyExecutorStatus;
  activeProjectId?: string;
  detail?: string;
};

export const autonomyHeartbeatSlotId = (activeProjectId?: string) => activeProjectId ? `project:${activeProjectId}` : "primary";

export const resolveAutonomyHeartbeat = (
  current: { runId: string | null; status: string; activeProjectId?: string | null; startedAt: Date } | null,
  input: AutonomyHeartbeatInput,
  now = new Date(),
  takeoverAfterMs = DEFAULT_AUTONOMY_HEARTBEAT_TAKEOVER_AFTER_MS,
) => {
  const differentRun = Boolean(current?.runId && current.runId !== input.runId);
  if (differentRun) {
    const currentRunWithinBudget = current?.status === "working"
      && current.startedAt.getTime() + takeoverAfterMs > now.getTime();
    if (input.status !== "working" || currentRunWithinBudget) {
      return {
        accepted: false as const,
        startedAt: current!.startedAt,
        reason: input.status !== "working" ? "run_owner_mismatch" as const : "active_run" as const,
      };
    }
  }
  const switchesActiveProject = Boolean(
    current?.status === "working"
    && current.runId === input.runId
    && current.activeProjectId
    && input.activeProjectId
    && current.activeProjectId !== input.activeProjectId,
  );
  if (switchesActiveProject) {
    return { accepted: false as const, startedAt: current!.startedAt, reason: "active_project" as const };
  }
  return {
    accepted: true as const,
    startedAt: !current || differentRun ? now : current.startedAt,
  };
};

export type AutonomyProjectRuntime = {
  projectId: string;
  projectSlug: string;
  projectName: string;
  enabled: boolean;
  status: AutonomyState["status"];
  lifecycle: CanonicalLifecycle;
  pendingWorkCount: number;
  completedWorkCount: number;
  maxWorkItemsPerRun: number;
  maxRunMinutes: number;
  activeWorkKind?: string;
  activeRunId?: string;
  leaseExpiresAt?: string;
  blockerReason?: string;
  blockerKind?: "human" | "retryable";
  retryAt?: string;
  executorStatus?: AutonomyExecutorStatus | "stale" | "offline";
  executorLastSeenAt?: string;
  executorRunId?: string;
  lastProgressAt?: string;
  stalled: boolean;
};

export type AutonomyRuntimeSnapshot = {
  executor?: {
    status: AutonomyExecutorStatus | "stale";
    instanceId: string;
    runId?: string;
    activeProjectId?: string;
    detail?: string;
    startedAt: string;
    lastSeenAt: string;
  };
  executors: Array<{
    status: AutonomyExecutorStatus | "stale";
    instanceId: string;
    runId?: string;
    activeProjectId?: string;
    detail?: string;
    startedAt: string;
    lastSeenAt: string;
  }>;
  counts: {
    connectedExecutors: number;
    enabledProjects: number;
    claimableProjects: number;
    activeProjects: number;
    blockedProjects: number;
    waitingRoadmapProjects: number;
    pendingWorkItems: number;
    stalledProjects: number;
  };
  projects: AutonomyProjectRuntime[];
};

type CompactAutonomyOptions = { itemLimit?: number; eventLimit?: number };

const clip = (value: string | undefined, limit: number) => {
  if (!value) return undefined;
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
};

export const compactAutonomyState = (state: AutonomyState, options: CompactAutonomyOptions = {}) => {
  const itemLimit = Math.max(1, Math.min(25, Math.trunc(options.itemLimit ?? 25)));
  const eventLimit = Math.max(0, Math.min(20, Math.trunc(options.eventLimit ?? 5)));
  const roadmap = state.roadmap;
  const allItems = roadmap?.phases.flatMap((phase) => phase.items) ?? [];
  const executionItems = allItems.filter((item) => item.scope !== "future" && item.scope !== "stretch");
  const currentPhase = roadmap?.phases[roadmap.currentPhaseIndex];
  const currentItems = currentPhase?.items ?? [];
  const firstActionableIndex = currentItems.findIndex((item) => item.status !== "completed" && item.scope !== "future" && item.scope !== "stretch");
  const itemWindowStart = firstActionableIndex < 0
    ? Math.max(0, currentItems.length - itemLimit)
    : Math.max(0, firstActionableIndex - Math.min(3, itemLimit - 1));
  const itemWindow = currentItems.slice(itemWindowStart, itemWindowStart + itemLimit);
  const itemCounts = {
    pending: currentItems.filter((item) => item.status === "pending" && item.scope !== "future" && item.scope !== "stretch").length,
    inProgress: currentItems.filter((item) => item.status === "in_progress" && item.scope !== "future" && item.scope !== "stretch").length,
    completed: currentItems.filter((item) => item.status === "completed" && item.scope !== "future" && item.scope !== "stretch").length,
    blocked: currentItems.filter((item) => item.status === "blocked" && item.scope !== "future" && item.scope !== "stretch").length,
  };
  return {
    version: state.version,
    enabled: state.enabled,
    status: state.status,
    profile: state.profile,
    lifecycle: canonicalLifecycleFromAutonomy(state),
    autoBrainstorm: state.autoBrainstorm,
    maxBrainstormIterations: state.maxBrainstormIterations,
    maxConsecutiveFailures: state.maxConsecutiveFailures,
    leaseMinutes: state.leaseMinutes,
    maxWorkItemsPerRun: state.maxWorkItemsPerRun,
    maxRunMinutes: state.maxRunMinutes,
    pauseAfterCurrent: state.pauseAfterCurrent,
    ...(roadmap ? { roadmap: {
      id: roadmap.id,
      title: roadmap.title,
      status: roadmap.status,
      currentPhaseIndex: roadmap.currentPhaseIndex,
      phaseCount: roadmap.phases.length,
      itemCounts: {
        pending: executionItems.filter((item) => item.status === "pending").length,
        inProgress: executionItems.filter((item) => item.status === "in_progress").length,
        completed: executionItems.filter((item) => item.status === "completed").length,
        blocked: executionItems.filter((item) => item.status === "blocked").length,
        future: allItems.length - executionItems.length,
      },
      ...(currentPhase ? { currentPhase: {
        id: currentPhase.id,
        title: currentPhase.title,
        objective: clip(currentPhase.objective, 1_000),
        status: currentPhase.status,
        brainstormIterations: currentPhase.brainstormIterations,
        brainstormConverged: currentPhase.brainstormConverged,
        validationFailures: currentPhase.validationFailures,
        itemCounts,
        items: itemWindow.map((item) => ({
          id: item.id,
          title: clip(item.title, 500),
          status: item.status,
          attempts: item.attempts,
          manualOrder: item.manualOrder,
          source: item.source,
          deliveryId: item.deliveryId,
          dependsOn: item.dependsOn,
          lastError: clip(item.lastError, 500),
        })),
        itemWindowStart,
        itemsReturned: itemWindow.length,
        totalItems: currentItems.length,
        hasMoreItems: currentItems.length > itemLimit,
      } } : {}),
    } } : {}),
    ...(state.activeLease ? { activeLease: state.activeLease } : {}),
    ...(state.blocker ? { blocker: { ...state.blocker, reason: clip(state.blocker.reason, 1_000) } } : {}),
    runs: state.runs.slice(-3),
    events: eventLimit ? state.events.slice(-eventLimit).map((entry) => ({ ...entry, summary: clip(entry.summary, 500) })) : [],
    updatedAt: state.updatedAt,
    updatedBy: state.updatedBy,
  };
};

const activeLease = (state: AutonomyState, now: number) => state.activeLease && Date.parse(state.activeLease.expiresAt) > now
  ? state.activeLease
  : undefined;

const latestProgressAt = (state: AutonomyState) => {
  const values = [
    state.updatedAt,
    state.activeLease?.createdAt,
    ...state.completedLeases.slice(-5).map((entry) => entry.completedAt),
    ...state.events.slice(-5).map((entry) => entry.at),
  ].map((value) => value ? Date.parse(value) : Number.NaN).filter(Number.isFinite);
  return values.length ? new Date(Math.max(...values)).toISOString() : undefined;
};

export const summarizeAutonomyProject = (input: {
  projectId: string;
  projectSlug: string;
  projectName: string;
  autonomy: unknown;
}, now = Date.now()): AutonomyProjectRuntime => {
  const state = normalizeAutonomyState(input.autonomy);
  const items = (state.roadmap?.phases.flatMap((phase) => phase.items) ?? [])
    .filter((item) => item.scope !== "future" && item.scope !== "stretch");
  const lease = activeLease(state, now);
  const lastProgressAt = latestProgressAt(state);
  return {
    projectId: input.projectId,
    projectSlug: input.projectSlug,
    projectName: input.projectName,
    enabled: state.enabled,
    status: state.status,
    lifecycle: canonicalLifecycleFromAutonomy(state, now),
    pendingWorkCount: items.filter((item) => item.status === "pending" || item.status === "in_progress").length,
    completedWorkCount: items.filter((item) => item.status === "completed").length,
    maxWorkItemsPerRun: state.maxWorkItemsPerRun,
    maxRunMinutes: state.maxRunMinutes,
    ...(lease ? { activeWorkKind: lease.kind, leaseExpiresAt: lease.expiresAt, ...(lease.runId ? { activeRunId: lease.runId } : {}) } : {}),
    ...(state.blocker?.reason ? { blockerReason: state.blocker.reason, blockerKind: state.blocker.kind, ...(state.blocker.retryAt ? { retryAt: state.blocker.retryAt } : {}) } : {}),
    ...(lastProgressAt ? { lastProgressAt } : {}),
    stalled: false,
  };
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};

const getProjectRunTakeoverMs = async (activeProjectId?: string) => {
  if (!activeProjectId) return DEFAULT_AUTONOMY_HEARTBEAT_TAKEOVER_AFTER_MS;
  const project = await prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: activeProjectId }, { slug: activeProjectId }, { readableId: activeProjectId }] },
    select: { workspaceState: { select: { notesJson: true } } },
  });
  if (!project) return DEFAULT_AUTONOMY_HEARTBEAT_TAKEOVER_AFTER_MS;
  const state = normalizeAutonomyState(asRecord(project.workspaceState?.notesJson).autonomy);
  return Math.min(DEFAULT_AUTONOMY_HEARTBEAT_TAKEOVER_AFTER_MS, state.maxRunMinutes * 60_000 + AUTONOMY_HEARTBEAT_GRACE_MS);
};

export const recordAutonomyExecutorHeartbeat = async (input: AutonomyHeartbeatInput) => {
  const heartbeatId = autonomyHeartbeatSlotId(input.activeProjectId);
  const takeoverAfterMs = await getProjectRunTakeoverMs(input.activeProjectId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const now = new Date();
    if (input.status === "working" && input.runId && input.activeProjectId) {
      const otherProjectForRun = await prisma.autonomyExecutorHeartbeat.findFirst({
        where: { id: { not: heartbeatId }, runId: input.runId, status: "working" },
      });
      if (otherProjectForRun) {
        return { heartbeat: otherProjectForRun, accepted: false as const, startedAt: otherProjectForRun.startedAt, reason: "active_project" as const };
      }
    }
    const current = await prisma.autonomyExecutorHeartbeat.findUnique({ where: { id: heartbeatId } });
    const resolution = resolveAutonomyHeartbeat(current, input, now, takeoverAfterMs);
    if (!resolution.accepted && current) return { heartbeat: current, ...resolution };
    const data = {
      instanceId: input.instanceId,
      runId: input.runId ?? null,
      status: input.status,
      activeProjectId: input.activeProjectId
        ?? (input.status === "working" && current?.runId === input.runId ? current?.activeProjectId : null),
      detail: input.detail ?? null,
      startedAt: resolution.startedAt,
      lastSeenAt: now,
    };
    if (current) {
      const updated = await prisma.autonomyExecutorHeartbeat.updateMany({
        where: { id: heartbeatId, updatedAt: current.updatedAt },
        data,
      });
      if (updated.count === 1) {
        const heartbeat = await prisma.autonomyExecutorHeartbeat.findUniqueOrThrow({ where: { id: heartbeatId } });
        return { heartbeat, accepted: true as const };
      }
      continue;
    }
    try {
      const heartbeat = await prisma.autonomyExecutorHeartbeat.create({ data: { id: heartbeatId, ...data } });
      return { heartbeat, accepted: true as const };
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  throw new Error("AUTONOMY_HEARTBEAT_CONFLICT");
};

export const touchAutonomyExecutorHeartbeat = async (runId: string, activeProjectId?: string) => {
  const updated = await prisma.autonomyExecutorHeartbeat.updateMany({
    where: {
      id: autonomyHeartbeatSlotId(activeProjectId),
      runId,
      status: "working",
      ...(activeProjectId ? { OR: [{ activeProjectId: null }, { activeProjectId }] } : {}),
    },
    data: {
      lastSeenAt: new Date(),
      ...(activeProjectId ? { activeProjectId } : {}),
    },
  });
  return updated.count === 1;
};

export const loadAutonomyRuntime = async (staleSeconds: number): Promise<AutonomyRuntimeSnapshot> => {
  const [workspaces, heartbeats] = await Promise.all([
    prisma.workspaceState.findMany({
      where: { project: { deletedAt: null } },
      select: { notesJson: true, project: { select: { id: true, slug: true, name: true } } },
    }),
    prisma.autonomyExecutorHeartbeat.findMany({ orderBy: { lastSeenAt: "desc" } }),
  ]);
  const now = Date.now();
  const executors = heartbeats.map((heartbeat) => {
    const fresh = heartbeat.lastSeenAt.getTime() >= now - staleSeconds * 1_000;
    return {
      status: fresh ? heartbeat.status as AutonomyExecutorStatus : "stale" as const,
      instanceId: heartbeat.instanceId,
      ...(heartbeat.runId ? { runId: heartbeat.runId } : {}),
      ...(heartbeat.activeProjectId ? { activeProjectId: heartbeat.activeProjectId } : {}),
      ...(heartbeat.detail ? { detail: heartbeat.detail } : {}),
      startedAt: heartbeat.startedAt.toISOString(),
      lastSeenAt: heartbeat.lastSeenAt.toISOString(),
    };
  });
  const projects: AutonomyProjectRuntime[] = workspaces.flatMap((workspace) => {
    const autonomy = asRecord(workspace.notesJson).autonomy;
    if (!autonomy || !Object.keys(asRecord(autonomy)).length) return [];
    const base = summarizeAutonomyProject({
      projectId: workspace.project.id,
      projectSlug: workspace.project.slug,
      projectName: workspace.project.name,
      autonomy,
    }, now);
    // Query order is newest first. Do not overwrite newer entries with older instances.
    const executorForProject = executors.find((candidate) => candidate.activeProjectId === workspace.project.slug || candidate.activeProjectId === workspace.project.id);
    const lastSeen = executorForProject?.lastSeenAt ? Date.parse(executorForProject.lastSeenAt) : Number.NaN;
    const expectedSilenceMs = Math.max(2 * 60 * 60_000, (base.maxRunMinutes + 65) * 60_000);
    const stalled = Boolean(base.enabled && base.status === "running" && base.pendingWorkCount > 0 && !base.activeWorkKind && (!Number.isFinite(lastSeen) || lastSeen < now - expectedSilenceMs));
    const executorStatus: AutonomyProjectRuntime["executorStatus"] = executorForProject?.status ?? "offline";
    return [{
      ...base,
      executorStatus,
      ...(executorForProject?.lastSeenAt ? { executorLastSeenAt: executorForProject.lastSeenAt } : {}),
      ...(executorForProject?.runId ? { executorRunId: executorForProject.runId } : {}),
      stalled,
    }];
  }).sort((left, right) => Number(right.stalled) - Number(left.stalled) || right.pendingWorkCount - left.pendingWorkCount || left.projectName.localeCompare(right.projectName));
  const enabled = projects.filter((project) => project.enabled);
  const executor = executors[0];
  return {
    ...(executor ? { executor } : {}),
    executors,
    counts: {
      connectedExecutors: executors.filter((candidate) => candidate.status !== "stale").length,
      enabledProjects: enabled.length,
      claimableProjects: enabled.filter((project) => project.status === "running" && project.pendingWorkCount > 0 && !project.activeWorkKind).length,
      activeProjects: enabled.filter((project) => Boolean(project.activeWorkKind)).length,
      blockedProjects: enabled.filter((project) => project.status === "blocked").length,
      waitingRoadmapProjects: enabled.filter((project) => project.status === "waiting_roadmap").length,
      pendingWorkItems: enabled.reduce((sum, project) => sum + project.pendingWorkCount, 0),
      stalledProjects: enabled.filter((project) => project.stalled).length,
    },
    projects,
  };
};
