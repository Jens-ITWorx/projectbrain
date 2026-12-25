import type { AutonomyRoadmapItem, AutonomyRoadmapPhase } from "../repositories/autonomyRepository.js";

export type AutonomyScheduleCandidate = {
  item: AutonomyRoadmapItem;
  phase?: AutonomyRoadmapPhase;
  phaseIndex: number;
  score: number;
  downstreamCount: number;
  conflictKeys: string[];
};

export type AutonomySchedulingPolicy = "balanced" | "downstream-impact";

const scopeWeight: Record<string, number> = {
  required: 42,
  committed: 30,
  stretch: 8,
  future: -40,
};

const riskWeight: Record<string, number> = {
  critical: 26,
  high: 18,
  medium: 10,
  normal: 4,
  low: 0,
};

const priorityWeight = (priority: number | undefined) => Math.max(0, Math.min(100, Math.trunc(priority ?? 50))) * 0.35;

const dependencyIds = (item: AutonomyRoadmapItem) => Array.from(new Set(item.dependsOn ?? []));

const isSchedulable = (item: AutonomyRoadmapItem) => item.scope !== "future" && item.scope !== "stretch";

/**
 * Precomputed lookups for one ranking pass. Readiness and downstream impact
 * were recomputed per item by scanning every item (O(n²) and worse for
 * dependency chains); with the index both are linear in items + dependencies.
 */
type ScheduleIndex = { completed: Set<string>; dependents: Map<string, string[]>; downstream: Map<string, number> };
const buildScheduleIndex = (allItems: AutonomyRoadmapItem[]): ScheduleIndex => {
  const completed = new Set(allItems.filter((item) => item.status === "completed").map((item) => item.id));
  const dependents = new Map<string, string[]>();
  for (const candidate of allItems) {
    if (!isSchedulable(candidate) || candidate.status === "completed") continue;
    for (const dependencyId of dependencyIds(candidate)) {
      const list = dependents.get(dependencyId);
      if (list) list.push(candidate.id);
      else dependents.set(dependencyId, [candidate.id]);
    }
  }
  return { completed, dependents, downstream: new Map() };
};
const isReadyIn = (item: AutonomyRoadmapItem, index: ScheduleIndex) =>
  item.status === "pending"
  && isSchedulable(item)
  && !item.waitingExternal
  && dependencyIds(item).every((dependencyId) => index.completed.has(dependencyId));
const downstreamCountIn = (item: AutonomyRoadmapItem, index: ScheduleIndex) => {
  const cached = index.downstream.get(item.id);
  if (cached !== undefined) return cached;
  const seen = new Set<string>();
  const queue = [item.id];
  while (queue.length) {
    for (const dependentId of index.dependents.get(queue.pop()!) ?? []) {
      if (seen.has(dependentId)) continue;
      seen.add(dependentId);
      queue.push(dependentId);
    }
  }
  index.downstream.set(item.id, seen.size);
  return seen.size;
};

export const autonomyItemIsReady = (item: AutonomyRoadmapItem, allItems: AutonomyRoadmapItem[]) =>
  isReadyIn(item, buildScheduleIndex(allItems));

export const downstreamCountForAutonomyItem = (item: AutonomyRoadmapItem, allItems: AutonomyRoadmapItem[]) =>
  downstreamCountIn(item, buildScheduleIndex(allItems));

export const conflictKeysForAutonomyItem = (item: AutonomyRoadmapItem) => [
  ...(item.touchedPaths ?? []).map((path) => `path:${path.toLowerCase()}`),
  ...(item.domain ? [`domain:${item.domain.toLowerCase()}`] : []),
  ...(item.deliveryId ? [`delivery:${item.deliveryId}`] : []),
];

const scoreWithDownstream = (
  item: AutonomyRoadmapItem,
  downstreamCount: number,
  phaseIndex: number,
  currentPhaseIndex: number,
  policy: AutonomySchedulingPolicy,
) => {
  const releaseBlocker = item.releaseBlocking ? 30 : 0;
  const userAssignment = item.source === "user_assignment" ? 36 : 0;
  const failurePenalty = Math.min(35, item.attempts * 7);
  const externalWaitPenalty = item.waitingExternal ? 80 : 0;
  const phasePreference = phaseIndex === currentPhaseIndex ? 12 : Math.max(-12, 4 - Math.abs(phaseIndex - currentPhaseIndex) * 4);
  const estimatedScopePenalty = Math.min(20, Math.max(0, item.estimatedScope ?? 0) * 2);
  return scopeWeight[item.scope ?? "committed"]
    + riskWeight[item.risk ?? "normal"]
    + priorityWeight(item.priority)
    + downstreamCount * (policy === "downstream-impact" ? 30 : 18)
    + releaseBlocker
    + userAssignment
    + phasePreference
    - failurePenalty
    - externalWaitPenalty
    - estimatedScopePenalty;
};

export const scoreAutonomyItem = (
  item: AutonomyRoadmapItem,
  allItems: AutonomyRoadmapItem[],
  phaseIndex = 0,
  currentPhaseIndex = phaseIndex,
  policy: AutonomySchedulingPolicy = "balanced",
) => scoreWithDownstream(item, downstreamCountForAutonomyItem(item, allItems), phaseIndex, currentPhaseIndex, policy);

const candidateFor = (
  item: AutonomyRoadmapItem,
  phase: AutonomyRoadmapPhase | undefined,
  index: ScheduleIndex,
  phaseIndex: number,
  currentPhaseIndex: number,
  policy: AutonomySchedulingPolicy,
): AutonomyScheduleCandidate => {
  const downstreamCount = downstreamCountIn(item, index);
  return {
    item,
    phase,
    phaseIndex,
    score: scoreWithDownstream(item, downstreamCount, phaseIndex, currentPhaseIndex, policy),
    downstreamCount,
    conflictKeys: conflictKeysForAutonomyItem(item),
  };
};

const compareAutonomyCandidates = (left: AutonomyScheduleCandidate, right: AutonomyScheduleCandidate) => {
  const leftManual = left.item.manualOrder;
  const rightManual = right.item.manualOrder;
  if (typeof leftManual === "number" || typeof rightManual === "number") {
    if (typeof leftManual !== "number") return 1;
    if (typeof rightManual !== "number") return -1;
    if (leftManual !== rightManual) return leftManual - rightManual;
  }
  return right.score - left.score || right.downstreamCount - left.downstreamCount || left.phaseIndex - right.phaseIndex || left.item.id.localeCompare(right.item.id);
};

export const rankAutonomyItems = (
  items: AutonomyRoadmapItem[],
  phaseIndex = 0,
  currentPhaseIndex = phaseIndex,
  policy: AutonomySchedulingPolicy = "balanced",
): AutonomyScheduleCandidate[] => {
  const index = buildScheduleIndex(items);
  return items
    .filter((item) => isReadyIn(item, index))
    .map((item) => candidateFor(item, undefined, index, phaseIndex, currentPhaseIndex, policy))
    .sort(compareAutonomyCandidates);
};

export const chooseNextAutonomyWork = (
  phases: AutonomyRoadmapPhase[],
  currentPhaseIndex: number,
  policy: AutonomySchedulingPolicy = "balanced",
): AutonomyScheduleCandidate | undefined => {
  const index = buildScheduleIndex(phases.flatMap((phase) => phase.items));
  let best: AutonomyScheduleCandidate | undefined;
  phases.forEach((phase, phaseIndex) => {
    for (const item of phase.items) {
      if (!isReadyIn(item, index)) continue;
      const candidate = candidateFor(item, phase, index, phaseIndex, currentPhaseIndex, policy);
      if (!best || compareAutonomyCandidates(candidate, best) < 0) best = candidate;
    }
  });
  return best;
};

export const planParallelAutonomyWork = (candidates: AutonomyScheduleCandidate[]) => {
  const groups: AutonomyScheduleCandidate[][] = [];
  for (const candidate of candidates) {
    const compatible = groups.find((group) => group.every((existing) =>
      existing.phaseIndex === candidate.phaseIndex
      && !existing.conflictKeys.some((key) => candidate.conflictKeys.includes(key))
      && !existing.item.releaseBlocking
      && !candidate.item.releaseBlocking));
    if (compatible) compatible.push(candidate);
    else groups.push([candidate]);
  }
  return groups;
};
