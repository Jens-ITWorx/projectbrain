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
      label: "Volledigheid van bewijs",
      score: proofScore,
      maxScore: 30,
      status: dimensionStatus(proofScore, 30),
      detail: `${proofReadyCount}/${requiredCount} vereiste bewijscategorieën hebben bijpassend gecontroleerd bewijs.`,
    },
    {
      id: "review-coverage",
      label: "Beoordelingsdekking",
      score: reviewScore,
      maxScore: 25,
      status: dimensionStatus(reviewScore, 25),
      detail: `${acceptedReviews}/${requiredCount} vereiste bewijscategorieën hebben goedgekeurde beoordelingsbeslissingen.`,
    },
    {
      id: "archive-state",
      label: "Archiefstatus",
      score: archiveScore,
      maxScore: 15,
      status: dimensionStatus(archiveScore, 15),
      detail: savedArchives.length
        ? `${savedArchives.length} releasearchief${savedArchives.length === 1 ? "" : "s"} saved.`
        : "Er is nog geen opgeslagen releasearchief.",
    },
    {
      id: "build-metadata",
      label: "Buildmetadata",
      score: metadataScore,
      maxScore: 10,
      status: dimensionStatus(metadataScore, 10),
      detail: `${providedBuildMetadata}/${buildMetadataValues.length} buildmetadatavelden zijn aangeleverd.`,
    },
    {
      id: "release-blockers",
      label: "Blokkadedruk",
      score: blockersScore,
      maxScore: 20,
      status: dimensionStatus(blockersScore, 20),
      detail: rcGoNoGo.blockers.length
        ? `${rcGoNoGo.blockers.length} blocker${rcGoNoGo.blockers.length === 1 ? "" : "s"} must be resolved.`
        : activeGuidanceCount
          ? `${activeGuidanceCount} begeleidingsactie${activeGuidanceCount === 1 ? "" : "s"} blijven over vóór de releasegoedkeuring.`
          : "Er zijn geen actieve releaseblokkades of begeleidingsacties meer.",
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
    label: status === "ready" ? "Releasekwaliteit gereed" : status === "watch" ? "Releasekwaliteit onder toezicht" : "Releasekwaliteit geblokkeerd",
    summary:
      status === "ready"
        ? "Releasebewijs, beoordelingen, archief en blokkades zijn op elkaar afgestemd voor de definitieve RC-tagbeoordeling."
        : status === "watch"
          ? "Het releasebewijs is deels afgestemd, maar resterend beoordelings- of metadatawerk moet vóór het taggen worden afgerond."
          : "De releasekwaliteit is geblokkeerd door ontbrekend bewijs, ontbrekende beoordelingen, blokkades of ontbrekend archiefbewijs.",
    dimensions,
  };
};
