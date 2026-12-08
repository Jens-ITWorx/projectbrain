import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import type { BuildMetadataValue } from "@/shared/lib/buildMetadata";
import type { ReleaseCenterGuidanceItem } from "@/shared/lib/releaseCenterGuidance";
import type { ReleaseArchiveRecord } from "@/shared/lib/model";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";
import type { ReleaseSignoffItem } from "@/shared/lib/releaseSignoff";

export type ReleaseCenterQualityStatus = "ready" | "watch" | "blocked";

export type ReleaseCenterQualityDimension = {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: ReleaseCenterQualityStatus;
  detail: string;
};

export type ReleaseCenterQualityScore = {
  score: number;
  maxScore: number;
  percentage: number;
  status: ReleaseCenterQualityStatus;
  label: string;
  summary: string;
  dimensions: ReleaseCenterQualityDimension[];
};

const clampScore = (value: number, maxScore: number) => Math.max(0, Math.min(maxScore, Math.round(value)));

const dimensionStatus = (score: number, maxScore: number): ReleaseCenterQualityStatus => {
  if (score >= maxScore) return "ready";
  if (score <= 0) return "blocked";
  return "watch";
};

export const buildReleaseCenterQualityScore = (
  requiredItems: ReleaseSignoffItem[],
  guidanceItems: ReleaseCenterGuidanceItem[],
  rcGoNoGo: ReleaseRcGoNoGoSummary,
  releaseEvidenceRecords: RealReleaseEvidenceRecord[],
  savedArchives: ReleaseArchiveRecord[],
  buildMetadataValues: BuildMetadataValue[],
): ReleaseCenterQualityScore => {
  const requiredCount = Math.max(1, requiredItems.length);
  const proofReadyCount = requiredItems.filter((item) => item.status === "ready").length;
  const acceptedReviews = rcGoNoGo.acceptedReviews;
  const activeGuidanceCount = guidanceItems.filter((item) => item.status !== "ready").length;
  const replacementCount = guidanceItems.filter((item) => item.status === "replace").length;
  const providedBuildMetadata = buildMetadataValues.filter((item) => item.provided).length;

  const proofScore = clampScore((proofReadyCount / requiredCount) * 30, 30);
  const reviewScore = clampScore((acceptedReviews / requiredCount) * 25, 25);
  const archiveScore = savedArchives.length ? 15 : 0;
  const metadataScore = buildMetadataValues.length
    ? clampScore((providedBuildMetadata / buildMetadataValues.length) * 10, 10)
    : 10;
  const blockersScore = rcGoNoGo.blockers.length || replacementCount
    ? 0
    : rcGoNoGo.warnings.length || activeGuidanceCount
      ? 10
      : 20;

  const dimensions: ReleaseCenterQualityDimension[] = [
    {
      id: "proof-completeness",
      label: "Proof completeness",
      score: proofScore,
      maxScore: 30,
      status: dimensionStatus(proofScore, 30),
      detail: `${proofReadyCount}/${requiredCount} required proof categories have matching verified evidence.`,
    },
    {
      id: "review-coverage",
      label: "Review coverage",
      score: reviewScore,
      maxScore: 25,
      status: dimensionStatus(reviewScore, 25),
      detail: `${acceptedReviews}/${requiredCount} required proof categories have accepted review decisions.`,
    },
    {
      id: "archive-state",
      label: "Archive state",
      score: archiveScore,
      maxScore: 15,
      status: dimensionStatus(archiveScore, 15),
      detail: savedArchives.length
        ? `${savedArchives.length} release archive snapshot${savedArchives.length === 1 ? "" : "s"} saved.`
        : "No saved release archive snapshot exists yet.",
    },
    {
      id: "build-metadata",
      label: "Build metadata",
      score: metadataScore,
      maxScore: 10,
      status: dimensionStatus(metadataScore, 10),
      detail: `${providedBuildMetadata}/${buildMetadataValues.length} build metadata fields are provided.`,
    },
    {
      id: "release-blockers",
      label: "Blocker pressure",
      score: blockersScore,
      maxScore: 20,
      status: dimensionStatus(blockersScore, 20),
      detail: rcGoNoGo.blockers.length
        ? `${rcGoNoGo.blockers.length} blocker${rcGoNoGo.blockers.length === 1 ? "" : "s"} must be resolved.`
        : activeGuidanceCount
          ? `${activeGuidanceCount} guidance action${activeGuidanceCount === 1 ? "" : "s"} remain before release signoff.`
          : "No active release blockers or guidance actions remain.",
    },
  ];

  const score = dimensions.reduce((total, item) => total + item.score, 0);
  const maxScore = dimensions.reduce((total, item) => total + item.maxScore, 0);
  const percentage = clampScore((score / maxScore) * 100, 100);
  const status: ReleaseCenterQualityStatus = rcGoNoGo.decision === "go"
    ? "ready"
    : rcGoNoGo.decision === "blocked" || percentage < 55
      ? "blocked"
      : "watch";

  return {
    score,
    maxScore,
    percentage,
    status,
    label: status === "ready" ? "Release quality ready" : status === "watch" ? "Release quality watch" : "Release quality blocked",
    summary:
      status === "ready"
        ? "Release proof, reviews, archive and blockers are aligned for final RC tag review."
        : status === "watch"
          ? "Release proof is partly aligned, but remaining review or metadata work should be closed before tagging."
          : "Release quality is blocked by missing proof, missing reviews, blockers or missing archive evidence.",
    dimensions,
  };
};
