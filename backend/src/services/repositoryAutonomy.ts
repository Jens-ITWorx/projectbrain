import { createHash } from "node:crypto";
import { prisma } from "../db/prisma.js";
import {
  appendAutonomyEvent,
  createAutonomyEvent,
  getAutonomyProject,
  getAutonomyState,
  saveAutonomyState,
  type AutonomyRoadmap,
  type AutonomyRoadmapItem,
  type AutonomyRoadmapPhase,
  type AutonomyState,
} from "../repositories/autonomyRepository.js";
import { parseRoadmapMarkdown } from "./autonomyRoadmap.js";

export type RepositoryPlanningSource = {
  path: string;
  content: string;
  contentSha?: string | null;
  commitSha?: string | null;
};

type BacklogTask = {
  id: string;
  title: string;
  milestone: string;
  dependsOn: string[];
  requirements: string[];
  plan?: string;
  execution?: string;
  status: string;
  evidence: string[];
  verifiedCommit?: string;
};

const REPOSITORY_PLAN_MARKER = "<!-- projectbrain:repository-plan ";

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};

const asString = (value: unknown, fallback = "") => typeof value === "string" ? value.trim() : fallback;
const stringArray = (value: unknown) => Array.isArray(value)
  ? value.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean)
  : [];

const slug = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72) || "repository-plan";

const digest = (source?: RepositoryPlanningSource) => {
  if (!source) return "none";
  return source.contentSha || source.commitSha || createHash("sha256").update(source.content).digest("hex");
};

const markerFor = (roadmap?: RepositoryPlanningSource, backlog?: RepositoryPlanningSource) =>
  `${REPOSITORY_PLAN_MARKER}roadmap=${roadmap?.path ?? "none"}@${digest(roadmap)};backlog=${backlog?.path ?? "none"}@${digest(backlog)} -->`;

export const isRepositoryManagedRoadmap = (roadmap?: AutonomyRoadmap) =>
  Boolean(roadmap?.sourceMarkdown.startsWith(REPOSITORY_PLAN_MARKER));

const parseRoadmapSections = (markdown: string) => {
  const sections = new Map<string, { title: string; objective: string }>();
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let key: string | undefined;
  let title = "";
  let body: string[] = [];

  const flush = () => {
    if (!key) return;
    const objective = body
      .map((line) => line.trim())
      .filter((line) => line && !/^\*\*Packets?:\*\*/i.test(line))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1_600);
    sections.set(key, { title: title || key, objective: objective || title || key });
  };

  for (const line of lines) {
    const heading = /^##\s+(M\d+)\s*(?:[—–:-]\s*)?(.*?)\s*$/.exec(line);
    if (!heading) {
      if (key) body.push(line);
      continue;
    }
    flush();
    key = heading[1].toUpperCase();
    title = heading[2]?.trim() ? `${key} — ${heading[2].trim()}` : key;
    body = [];
  }
  flush();
  return sections;
};

const parseBacklog = (content: string): { project: string; executionEnabled: boolean; tasks: BacklogTask[] } | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return undefined;
  }
  const document = asRecord(parsed);
  const rows = Array.isArray(document.tasks) ? document.tasks : [];
  const tasks = rows.flatMap((value): BacklogTask[] => {
    const row = asRecord(value);
    const id = asString(row.id);
    const title = asString(row.title);
    if (!id || !title) return [];
    return [{
      id,
      title,
      milestone: asString(row.milestone, "Execution"),
      dependsOn: stringArray(row.depends_on),
      requirements: stringArray(row.requirements),
      ...(asString(row.plan) ? { plan: asString(row.plan) } : {}),
      ...(asString(row.execution) ? { execution: asString(row.execution) } : {}),
      status: asString(row.status, "planned"),
      evidence: stringArray(row.evidence),
      ...(asString(row.verified_commit) ? { verifiedCommit: asString(row.verified_commit) } : {}),
    }];
  });
  if (!tasks.length) return undefined;
  return {
    project: asString(document.project, "Repository"),
    executionEnabled: document.execution_enabled !== false,
    tasks,
  };
};

const taskInstruction = (task: BacklogTask, waitingExternal: boolean) => [
  `Execute ${task.id}: ${task.title}.`,
  task.plan ? `Use ${task.plan} as the authoritative packet plan.` : undefined,
  task.requirements.length ? `Requirements: ${task.requirements.join(", ")}.` : undefined,
  task.execution ? `Execution class: ${task.execution}.` : undefined,
  waitingExternal ? "Repository state currently marks this work as externally gated; do not perform mutating execution until the gate is cleared." : undefined,
].filter((part): part is string => Boolean(part)).join(" ");

const normalizePhases = (phases: AutonomyRoadmapPhase[]) => {
  const firstOpen = phases.findIndex((phase) => phase.items.some((item) => item.status !== "completed"));
  phases.forEach((phase, index) => {
    if (phase.items.length > 0 && phase.items.every((item) => item.status === "completed")) phase.status = "completed";
    else phase.status = index === (firstOpen < 0 ? 0 : firstOpen) ? "active" : "pending";
  });
  return firstOpen;
};

export const buildRepositoryAutonomyRoadmap = (input: {
  roadmap?: RepositoryPlanningSource;
  backlog?: RepositoryPlanningSource;
  importedAt?: string;
}): AutonomyRoadmap | undefined => {
  const importedAt = input.importedAt ?? new Date().toISOString();
  const marker = markerFor(input.roadmap, input.backlog);
  const backlog = input.backlog ? parseBacklog(input.backlog.content) : undefined;

  if (backlog) {
    const sections = parseRoadmapSections(input.roadmap?.content ?? "");
    const grouped = new Map<string, BacklogTask[]>();
    for (const task of backlog.tasks) grouped.set(task.milestone, [...(grouped.get(task.milestone) ?? []), task]);

    const phases: AutonomyRoadmapPhase[] = Array.from(grouped.entries()).map(([milestone, tasks], index) => {
      const section = sections.get(milestone.toUpperCase());
      const items: AutonomyRoadmapItem[] = tasks.map((task) => {
        const waitingExternal = task.status === "blocked_external"
          || (!backlog.executionEnabled && task.execution?.toLowerCase() === "lab");
        const completionEvidence = [...task.evidence, ...(task.verifiedCommit ? [task.verifiedCommit] : [])];
        return {
          id: task.id,
          title: `${task.id} — ${task.title}`,
          instruction: taskInstruction(task, waitingExternal),
          source: "roadmap",
          createdAt: importedAt,
          status: task.status === "verified" ? "completed" : "pending",
          attempts: 0,
          priority: Math.max(1, 100 - index * 8),
          scope: "committed",
          ...(waitingExternal ? { waitingExternal: true } : {}),
          ...(task.dependsOn.length ? { dependsOn: task.dependsOn } : {}),
          ...(completionEvidence.length ? { completionEvidence } : {}),
          domain: milestone,
        };
      });
      return {
        id: `repository-phase-${slug(milestone)}`,
        title: section?.title ?? milestone,
        objective: section?.objective ?? `Complete the committed ${milestone} repository backlog according to its linked packet plans and dependencies.`,
        status: "pending",
        brainstormIterations: 0,
        brainstormConverged: true,
        validationFailures: 0,
        items,
      };
    });

    const firstOpen = normalizePhases(phases);
    const completed = firstOpen < 0;
    return {
      id: `repository-roadmap-${slug(input.backlog?.path ?? "backlog")}`,
      title: `${backlog.project} repository plan`,
      sourceMarkdown: `${marker}\n${input.roadmap?.content ?? "# Repository execution plan"}`,
      status: completed ? "completed" : "active",
      currentPhaseIndex: completed ? Math.max(0, phases.length - 1) : firstOpen,
      phases,
      importedAt,
      ...(completed ? { completedAt: importedAt } : {}),
    };
  }

  if (!input.roadmap?.content.trim()) return undefined;
  const parsed = parseRoadmapMarkdown(input.roadmap.content);
  parsed.id = `repository-roadmap-${slug(input.roadmap.path)}`;
  parsed.sourceMarkdown = `${marker}\n${input.roadmap.content}`;
  parsed.importedAt = importedAt;
  parsed.phases.forEach((phase) => {
    phase.items.forEach((item) => {
      item.source = "roadmap";
      item.scope = item.scope ?? "committed";
    });
  });
  return parsed;
};

const preserveRuntimeItem = (incoming: AutonomyRoadmapItem, current?: AutonomyRoadmapItem): AutonomyRoadmapItem => {
  if (!current) return incoming;
  // Once a repository item exists in runtime state, a planning-file refresh may
  // preserve completion but may not newly grant it. New completion must come
  // from canonical Gitea execution reconciliation (or the legacy delivery path).
  const status = current.status === "completed"
    ? "completed"
    : current.status === "blocked"
      ? "blocked"
      : incoming.status === "completed"
        ? current.status
        : incoming.status;
  const completionEvidence = Array.from(new Set([...(incoming.completionEvidence ?? []), ...(current.completionEvidence ?? [])]));
  return {
    ...incoming,
    status,
    attempts: current.attempts,
    createdAt: current.createdAt ?? incoming.createdAt,
    ...(current.deliveryId ? { deliveryId: current.deliveryId } : {}),
    ...(current.lastResult ? { lastResult: current.lastResult } : {}),
    ...(current.lastError ? { lastError: current.lastError } : {}),
    ...(completionEvidence.length ? { completionEvidence } : {}),
  };
};

export const mergeRepositoryAutonomyRoadmap = (current: AutonomyRoadmap, incoming: AutonomyRoadmap): AutonomyRoadmap => {
  const existing = new Map(current.phases.flatMap((phase) => phase.items).map((item) => [item.id, item]));
  const incomingIds = new Set(incoming.phases.flatMap((phase) => phase.items).map((item) => item.id));
  const phases = incoming.phases.map((phase) => ({
    ...phase,
    items: phase.items.map((item) => preserveRuntimeItem(item, existing.get(item.id))),
  }));

  // Explicit assignments and runtime-discovered repair work are durable and
  // must survive a repository-plan refresh. Repository items that disappeared
  // from the authoritative backlog are intentionally not resurrected.
  for (const oldPhase of current.phases) {
    const extras = oldPhase.items.filter((item) => !incomingIds.has(item.id) && item.source !== "roadmap");
    if (!extras.length || !phases.length) continue;
    const target = phases.find((phase) => phase.id === oldPhase.id)
      ?? phases.find((phase) => phase.status === "active")
      ?? phases[0];
    if (!target) continue;
    target.items.unshift(...extras);
  }

  const firstOpen = normalizePhases(phases);
  const completed = firstOpen < 0;
  return {
    ...incoming,
    id: current.id || incoming.id,
    phases,
    status: completed ? "completed" : "active",
    currentPhaseIndex: completed ? Math.max(0, phases.length - 1) : firstOpen,
    ...(completed ? { completedAt: current.completedAt ?? new Date().toISOString() } : {}),
  };
};

const assignmentOnlyRoadmap = (roadmap: AutonomyRoadmap) => {
  const items = roadmap.phases.flatMap((phase) => phase.items);
  return items.length > 0 && items.every((item) => item.source === "user_assignment");
};

export const reconcileRepositoryAutonomyRoadmap = async (projectIdOrSlug: string, actor = "system") => {
  const initialProject = await getAutonomyProject(projectIdOrSlug);
  let state = await getAutonomyState(initialProject.id);
  if (!state.enabled) return { state, changed: false, reason: "auto_mode_disabled" as const };

  const primary = await prisma.giteaRepositoryLink.findFirst({
    where: { projectId: initialProject.id },
    orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
    select: { id: true },
  });
  if (!primary) return { state, changed: false, reason: "repository_not_linked" as const };

  const sourceRows = await prisma.projectSource.findMany({
    where: { projectId: initialProject.id, repositoryLinkId: primary.id, inputMode: "git", status: "processed" },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { path: true, content: true, contentSha: true, commitSha: true },
  });
  const sources = sourceRows.flatMap((row): RepositoryPlanningSource[] => row.path ? [{ ...row, path: row.path }] : []);
  const backlog = sources.find((source) => source.path.toLowerCase() === "docs/implementation/backlog.json")
    ?? sources.find((source) => /(^|\/)backlog\.json$/i.test(source.path));
  const roadmap = sources.find((source) => source.path.toLowerCase() === "roadmap.md")
    ?? sources.find((source) => /(^|\/)roadmap\.md$/i.test(source.path));
  const incoming = buildRepositoryAutonomyRoadmap({ roadmap, backlog });
  if (!incoming) return { state, changed: false, reason: "repository_plan_not_found" as const };

  const current = state.roadmap;
  if (current && !isRepositoryManagedRoadmap(current) && !assignmentOnlyRoadmap(current)) {
    return { state, changed: false, reason: "explicit_plan_preserved" as const };
  }
  if (current?.sourceMarkdown.startsWith(markerFor(roadmap, backlog))) {
    return { state, changed: false, reason: "repository_plan_current" as const };
  }
  if (state.activeLease) {
    return { state, changed: false, reason: "active_lease_deferred" as const };
  }

  const reconciled = current ? mergeRepositoryAutonomyRoadmap(current, incoming) : incoming;
  const validPhaseIds = new Set(reconciled.phases.map((phase) => phase.id));
  const validItemIds = new Set(reconciled.phases.flatMap((phase) => phase.items).map((item) => item.id));
  if (state.blocker && (
    (state.blocker.phaseId && !validPhaseIds.has(state.blocker.phaseId))
    || (state.blocker.itemId && !validItemIds.has(state.blocker.itemId))
  )) delete state.blocker;

  state = {
    ...state,
    roadmap: reconciled,
    status: !state.enabled
      ? "off"
      : reconciled.status === "completed"
        ? "completed"
        : state.blocker ? "blocked" : "running",
  };
  state = appendAutonomyEvent(
    state,
    createAutonomyEvent(
      current ? "autonomy.repository_plan.reconciled" : "autonomy.repository_plan.bootstrapped",
      actor,
      current
        ? `Reconciled Auto Mode with repository plan '${reconciled.title}'.`
        : `Bootstrapped Auto Mode from repository plan '${reconciled.title}'.`,
    ),
  );

  // getAutonomyState may have persisted an expired lease/retry transition, so
  // reload the project row before applying the CAS-protected autonomy update.
  const freshProject = await getAutonomyProject(initialProject.id);
  state = await saveAutonomyState(freshProject, state, actor);
  return { state, changed: true, reason: current ? "repository_plan_reconciled" as const : "repository_plan_bootstrapped" as const };
};
