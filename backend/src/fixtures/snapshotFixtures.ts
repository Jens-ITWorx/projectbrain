import type {
  CreateSnapshotRequestDto,
  SnapshotCompareDto,
  SnapshotDto,
  SnapshotListFilters,
} from "../types/api.js";

let snapshotCounter = 2;

export const snapshotFixtures: SnapshotDto[] = [
  {
    id: "sn-widefrog-001",
    timestamp: "2026-06-03T14:00:00Z",
    sourceRun: "import-analysis",
    projectId: "widefrog",
    itemsAdded: ["f-auth-mfa", "B-MFA-01", "cp-widefrog-core"],
    itemsRemoved: [],
    diffs: [
      {
        section: "Feature Map",
        before: "Auth flow had no MFA feature",
        after: "Added MFA feature with checks and constraints",
        reason: "Architecture-first ingest revealed critical auth risk",
      },
    ],
    keyRisks: ["MFA edge-case not covered in streaming contexts"],
    summary: "First architecture-first snapshot for auth stabilisation.",
  },
];

export const listSnapshotsForProject = (projectId: string): SnapshotDto[] =>
  snapshotFixtures.filter((snapshot) => snapshot.projectId === projectId);

export const findSnapshot = (
  projectId: string,
  snapshotId: string,
): SnapshotDto | undefined =>
  snapshotFixtures.find(
    (snapshot) => snapshot.projectId === projectId && snapshot.id === snapshotId,
  );

export const applySnapshotFilters = (
  snapshots: SnapshotDto[],
  filters: SnapshotListFilters,
): SnapshotDto[] =>
  snapshots.filter((snapshot) => {
    if (
      filters.sourceRun?.length &&
      !filters.sourceRun.includes(snapshot.sourceRun)
    ) {
      return false;
    }
    if (filters.from && snapshot.timestamp < filters.from) return false;
    if (filters.to && snapshot.timestamp > filters.to) return false;
    if (
      filters.containsRisk &&
      !snapshot.keyRisks.some((risk) =>
        risk.toLowerCase().includes(filters.containsRisk?.toLowerCase() ?? ""),
      )
    ) {
      return false;
    }

    return true;
  });

export const createSnapshot = (
  projectId: string,
  body: CreateSnapshotRequestDto,
): SnapshotDto => {
  const timestamp = new Date().toISOString();
  const snapshot: SnapshotDto = {
    id: `sn-${projectId}-${String(snapshotCounter++).padStart(3, "0")}`,
    timestamp,
    sourceRun: body.sourceRun ?? "manual",
    projectId,
    itemsAdded: [],
    itemsRemoved: [],
    diffs: [
      {
        section: "R6 Snapshot",
        before: "Previous fixture state",
        after: "New deterministic snapshot state",
        reason: "Snapshot created through real backend R6 API.",
      },
    ],
    keyRisks: body.keyRisks ?? [],
    summary: body.summary?.trim() || "Deterministic backend snapshot.",
  };

  snapshotFixtures.push(snapshot);
  return snapshot;
};

export const compareSnapshots = (
  projectId: string,
  baseSnapshotId: string,
  targetSnapshotId: string,
): SnapshotCompareDto | undefined => {
  const baseSnapshot = findSnapshot(projectId, baseSnapshotId);
  const targetSnapshot = findSnapshot(projectId, targetSnapshotId);
  if (!baseSnapshot || !targetSnapshot) return undefined;

  const added = targetSnapshot.itemsAdded.filter(
    (item) => !baseSnapshot.itemsAdded.includes(item),
  );
  const removed = baseSnapshot.itemsAdded.filter(
    (item) => !targetSnapshot.itemsAdded.includes(item),
  );
  const conflictCount = targetSnapshot.keyRisks.filter((risk) =>
    baseSnapshot.keyRisks.includes(risk),
  ).length;

  return {
    baseSnapshotId,
    targetSnapshotId,
    added,
    removed,
    sectionCount: targetSnapshot.diffs.length,
    conflictCount,
    summary: `Compared ${baseSnapshotId} to ${targetSnapshotId}: ${added.length} added, ${removed.length} removed.`,
  };
};
