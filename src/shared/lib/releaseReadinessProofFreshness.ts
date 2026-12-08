import type { ReleaseArchiveRecord } from "@/shared/lib/model";
import type { ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";

export type ReleaseReadinessProofFreshnessStatus = "current" | "stale" | "review";

export type ReleaseReadinessProofFreshness = {
  isReadinessProof: boolean;
  status: ReleaseReadinessProofFreshnessStatus;
  label: string;
  summary: string;
  actionLabel: string;
  actionSummary: string;
  reasons: string[];
  storedQualityScore?: number;
  storedQualityMaxScore?: number;
  storedQualityPercentage?: number;
};

export type ReleaseReadinessProofCurrentState = {
  rcGoNoGo: ReleaseRcGoNoGoSummary;
  qualityScore: ReleaseCenterQualityScore;
  evidenceRecordIds: string[];
};

const parseStoredQuality = (markdown: string) => {
  const match = markdown.match(/- Score: (\d+)\/(\d+) \((\d+)%\)/);
  if (!match) return undefined;
  return {
    score: Number(match[1]),
    maxScore: Number(match[2]),
    percentage: Number(match[3]),
  };
};

const sameIds = (left: string[], right: string[]) => {
  if (left.length !== right.length) return false;
  const normalizedLeft = [...left].sort();
  const normalizedRight = [...right].sort();
  return normalizedLeft.every((item, index) => item === normalizedRight[index]);
};

export const isReleaseReadinessProofRecord = (archive: ReleaseArchiveRecord) =>
  archive.id.startsWith("release-readiness-")
  || archive.filename.includes("release-readiness")
  || archive.title.toLowerCase().includes("readiness summary proof")
  || archive.notes?.toLowerCase().includes("readiness export");

export const buildReleaseReadinessProofFreshness = (
  archive: ReleaseArchiveRecord,
  current: ReleaseReadinessProofCurrentState,
): ReleaseReadinessProofFreshness => {
  const isReadinessProof = isReleaseReadinessProofRecord(archive);
  const storedQuality = parseStoredQuality(archive.markdown);

  if (!isReadinessProof) {
    return {
      isReadinessProof: false,
      status: "review",
      label: "Archive snapshot",
      summary: "This saved item is a release archive snapshot, not a readiness proof export.",
      actionLabel: "Review archive separately",
      actionSummary: "Use archive actions for release notes and tag context; use readiness proof actions for score and evidence freshness.",
      reasons: ["Archive snapshots preserve release notes and tag context separately from readiness proof freshness."],
    };
  }

  const reasons: string[] = [];

  if (archive.decision !== current.rcGoNoGo.decision) {
    reasons.push(`Decision changed from ${archive.verdictLabel} to ${current.rcGoNoGo.label}.`);
  }

  if (storedQuality) {
    if (storedQuality.score !== current.qualityScore.score || storedQuality.maxScore !== current.qualityScore.maxScore) {
      reasons.push(`Quality score changed from ${storedQuality.score}/${storedQuality.maxScore} to ${current.qualityScore.score}/${current.qualityScore.maxScore}.`);
    }
  } else {
    reasons.push("Stored readiness markdown has no parseable quality score.");
  }

  if (!sameIds(archive.evidenceRecordIds, current.evidenceRecordIds)) {
    reasons.push("Release evidence set changed since this proof was saved.");
  }

  if (!reasons.length) {
    return {
      isReadinessProof: true,
      status: "current",
      label: "Current readiness proof",
      summary: "This saved readiness proof matches the current decision, quality score and release evidence set.",
      actionLabel: "Keep current proof",
      actionSummary: "No refresh is required unless you want a new timestamped readiness proof.",
      reasons: ["Safe to treat as the current saved readiness proof for this cockpit state."],
      storedQualityScore: storedQuality?.score,
      storedQualityMaxScore: storedQuality?.maxScore,
      storedQualityPercentage: storedQuality?.percentage,
    };
  }

  return {
    isReadinessProof: true,
    status: storedQuality ? "stale" : "review",
    label: storedQuality ? "Stale readiness proof" : "Review readiness proof",
    summary: storedQuality
      ? "This saved readiness proof no longer matches the current release cockpit state."
      : "This saved readiness proof needs operator review before it is treated as current.",
    actionLabel: storedQuality ? "Refresh readiness proof" : "Review proof details",
    actionSummary: storedQuality
      ? "Save a fresh readiness proof after resolving or accepting the current score, blockers and evidence changes."
      : "Compare this proof with the current cockpit state before using it for release decisions.",
    reasons,
    storedQualityScore: storedQuality?.score,
    storedQualityMaxScore: storedQuality?.maxScore,
    storedQualityPercentage: storedQuality?.percentage,
  };
};
