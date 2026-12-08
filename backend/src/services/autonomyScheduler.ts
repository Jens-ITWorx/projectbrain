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

export const autonomyItemIsReady = (item: AutonomyRoadmapItem, allItems: AutonomyRoadmapItem[]) =>
  item.status === "pending"
  && item.scope !== "future"
  && item.scope !== "stretch"
  && !item.waitingExternal
  && dependencyIds(item).every((dependencyId) => allItems.some((candidate) => candidate.id === dependencyId && candidate.status === "completed"));

export const downstreamCountForAutonomyItem = (item: AutonomyRoadmapItem, allItems: AutonomyRoadmapItem[]) => {
  const reverse = new Map(allItems
    .filter((candidate) => candidate.scope !== "future" && candidate.scope !== "stretch" && candidate.status !== "completed")
    .map((candidate) => [candidate.id, dependencyIds(candidate)]));
  const seen = new Set<string>();
  const visit = (id: string) => {
    for (const [candidateId, dependencies] of reverse) {
      if (!dependencies.includes(id) || seen.has(candidateId)) continue;
      seen.add(candidateId);
      visit(candidateId);
    }
  };
  visit(item.id);
  return seen.size;
};

export const conflictKeysForAutonomyItem = (item: AutonomyRoadmapItem) => [
  ...(item.touchedPaths ?? []).map((path) => `path:${path.toLowerCase()}`),
  ...(item.domain ? [`domain:${item.domain.toLowerCase()}`] : []),
  ...(item.deliveryId ? [`delivery:${item.deliveryId}`] : []),
];

export const scoreAutonomyItem = (
  item: AutonomyRoadmapItem,
  allItems: AutonomyRoadmapItem[],
  phaseIndex = 0,
  currentPhaseIndex = phaseIndex,
  policy: AutonomySchedulingPolicy = "balanced",
) => {
  const downstreamCount = downstreamCountForAutonomyItem(item, allItems);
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
): AutonomyScheduleCandidate[] => items
  .filter((item) => autonomyItemIsReady(item, items))
  .map((item) => ({
    item,
    phase: undefined,
    phaseIndex,
    score: scoreAutonomyItem(item, items, phaseIndex, currentPhaseIndex, policy),
    downstreamCount: downstreamCountForAutonomyItem(item, items),
    conflictKeys: conflictKeysForAutonomyItem(item),
  }))
  .sort(compareAutonomyCandidates);

export const chooseNextAutonomyWork = (
  phases: AutonomyRoadmapPhase[],
  currentPhaseIndex: number,
  policy: AutonomySchedulingPolicy = "balanced",
): AutonomyScheduleCandidate | undefined => {
  const allItems = phases.flatMap((phase) => phase.items);
  const candidates = phases.flatMap((phase, phaseIndex) => phase.items
    .filter((item) => autonomyItemIsReady(item, allItems))
    .map((item) => ({
      item,
      phase,
      phaseIndex,
      score: scoreAutonomyItem(item, allItems, phaseIndex, currentPhaseIndex, policy),
      downstreamCount: downstreamCountForAutonomyItem(item, allItems),
      conflictKeys: conflictKeysForAutonomyItem(item),
    })));
  return candidates.sort(compareAutonomyCandidates)[0];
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
