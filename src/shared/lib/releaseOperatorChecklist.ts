import type { ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import type { ReleaseCenterImproveAction } from "@/shared/lib/releaseCenterImproveAction";
import type { ReleaseReadinessProofFreshness } from "@/shared/lib/releaseReadinessProofFreshness";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";
import type { ReleaseSignoffItem } from "@/shared/lib/releaseSignoff";

export type ReleaseOperatorChecklistItemStatus = "done" | "action" | "blocked";

export type ReleaseOperatorChecklistItem = {
  id: string;
  label: string;
  summary: string;
  status: ReleaseOperatorChecklistItemStatus;
  route: string;
  ctaLabel: string;
  targetHint: string;
};

export type ReleaseOperatorChecklist = {
  status: "tag-ready" | "needs-action" | "blocked";
  label: string;
  summary: string;
  doneCount: number;
  totalCount: number;
  nextItem: ReleaseOperatorChecklistItem;
  items: ReleaseOperatorChecklistItem[];
};

const itemStatus = (done: boolean, blocked = false): ReleaseOperatorChecklistItemStatus => {
  if (done) return "done";
  return blocked ? "blocked" : "action";
};

export const buildReleaseOperatorChecklist = (
  projectId: string,
  requiredItems: ReleaseSignoffItem[],
  rcGoNoGo: ReleaseRcGoNoGoSummary,
  qualityScore: ReleaseCenterQualityScore,
  savedArchivesCount: number,
  readinessProofFreshness: ReleaseReadinessProofFreshness | undefined,
  providedBuildMetadataCount: number,
  totalBuildMetadataCount: number,
  improveAction: ReleaseCenterImproveAction | undefined,
): ReleaseOperatorChecklist => {
  const requiredProofReady = requiredItems.filter((item) => item.status === "ready").length;
  const proofComplete = requiredProofReady === requiredItems.length;
  const reviewsComplete = rcGoNoGo.acceptedReviews >= rcGoNoGo.requiredProof;
  const noBlockers = rcGoNoGo.blockers.length === 0;
  const hasArchive = savedArchivesCount > 0;
  const readinessProofCurrent = readinessProofFreshness?.status === "current";
  const metadataComplete = totalBuildMetadataCount === 0 || providedBuildMetadataCount === totalBuildMetadataCount;

  const items: ReleaseOperatorChecklistItem[] = [
    {
      id: "proof-complete",
      label: "Required proof captured",
      summary: `${requiredProofReady}/${requiredItems.length} required proof categories are ready.`,
      status: itemStatus(proofComplete, !proofComplete && rcGoNoGo.decision === "blocked"),
      route: `/projects/${projectId}/runtime?releaseEvidenceRequirement=required-proof#release-evidence`,
      ctaLabel: proofComplete ? "Review proof" : "Capture proof",
      targetHint: "Lands on Runtime evidence capture.",
    },
    {
      id: "reviews-accepted",
      label: "Proof reviews accepted",
      summary: `${rcGoNoGo.acceptedReviews}/${rcGoNoGo.requiredProof} required reviews are accepted.`,
      status: itemStatus(reviewsComplete, proofComplete && !reviewsComplete),
      route: `/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator&focus=review-decisions#release-proof-history`,
      ctaLabel: reviewsComplete ? "Review decisions" : "Review proof",
      targetHint: "Lands on filtered release proof history.",
    },
    {
      id: "blockers-clear",
      label: "Blockers clear",
      summary: noBlockers ? "No RC blockers remain." : `${rcGoNoGo.blockers.length} blocker${rcGoNoGo.blockers.length === 1 ? "" : "s"} remain.`,
      status: itemStatus(noBlockers, !noBlockers),
      route: improveAction?.route ?? `/projects/${projectId}/release#blockers-and-warnings`,
      ctaLabel: noBlockers ? "Inspect verdict" : "Resolve blocker",
      targetHint: improveAction ? "Lands on the highest-impact fix target." : "Lands on Release Center blockers.",
    },
    {
      id: "archive-saved",
      label: "Release archive saved",
      summary: hasArchive ? `${savedArchivesCount} release archive snapshot${savedArchivesCount === 1 ? "" : "s"} saved.` : "No saved release archive snapshot yet.",
      status: itemStatus(hasArchive),
      route: `/projects/${projectId}/release#saved-release-archives`,
      ctaLabel: hasArchive ? "Review archive" : "Save archive",
      targetHint: "Lands on saved release archives.",
    },
    {
      id: "readiness-proof-current",
      label: "Readiness proof current",
      summary: readinessProofFreshness?.summary ?? "No saved readiness proof exists yet.",
      status: itemStatus(readinessProofCurrent, Boolean(readinessProofFreshness && readinessProofFreshness.status !== "current")),
      route: `/projects/${projectId}/release#readiness-proof-freshness`,
      ctaLabel: readinessProofCurrent ? "Review proof" : "Refresh proof",
      targetHint: "Lands on readiness proof freshness.",
    },
    {
      id: "metadata-complete",
      label: "Build metadata complete",
      summary: `${providedBuildMetadataCount}/${totalBuildMetadataCount} build metadata fields are provided.`,
      status: itemStatus(metadataComplete),
      route: `/projects/${projectId}/runtime#build-metadata`,
      ctaLabel: metadataComplete ? "Review metadata" : "Add metadata",
      targetHint: "Lands on build identity metadata.",
    },
  ];

  const doneCount = items.filter((item) => item.status === "done").length;
  const blockedCount = items.filter((item) => item.status === "blocked").length;
  const nextItem = items.find((item) => item.status === "blocked") ?? items.find((item) => item.status === "action") ?? items[0];
  const status = doneCount === items.length && qualityScore.status === "ready"
    ? "tag-ready"
    : blockedCount
      ? "blocked"
      : "needs-action";

  return {
    status,
    label: status === "tag-ready" ? "Tag-ready checklist" : status === "blocked" ? "Release checklist blocked" : "Release checklist needs action",
    summary: status === "tag-ready"
      ? "All release operator checklist items are complete for final tag review."
      : `${items.length - doneCount} checklist item${items.length - doneCount === 1 ? "" : "s"} still need operator attention before tag-ready.`,
    doneCount,
    totalCount: items.length,
    nextItem,
    items,
  };
};
