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
      label: "Vereist bewijs vastgelegd",
      summary: `${requiredProofReady}/${requiredItems.length} vereiste bewijscategorieën zijn gereed.`,
      status: itemStatus(proofComplete, !proofComplete && rcGoNoGo.decision === "blocked"),
      route: `/projects/${projectId}/runtime?releaseEvidenceRequirement=required-proof#release-evidence`,
      ctaLabel: proofComplete ? "Bewijs beoordelen" : "Bewijs vastleggen",
      targetHint: "Brengt je bij het vastleggen van runtimebewijs.",
    },
    {
      id: "reviews-accepted",
      label: "Bewijsbeoordelingen goedgekeurd",
      summary: `${rcGoNoGo.acceptedReviews}/${rcGoNoGo.requiredProof} vereiste beoordelingen zijn goedgekeurd.`,
      status: itemStatus(reviewsComplete, proofComplete && !reviewsComplete),
      route: `/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator&focus=review-decisions#release-proof-history`,
      ctaLabel: reviewsComplete ? "Beoordelingsbeslissingen" : "Bewijs beoordelen",
      targetHint: "Brengt je bij de gefilterde geschiedenis van releasebewijs.",
    },
    {
      id: "blockers-clear",
      label: "Blokkades opgelost",
      summary: noBlockers ? "Er zijn geen RC-blokkades meer." : `${rcGoNoGo.blockers.length} blocker${rcGoNoGo.blockers.length === 1 ? "" : "s"} remain.`,
      status: itemStatus(noBlockers, !noBlockers),
      route: improveAction?.route ?? `/projects/${projectId}/release#blockers-and-warnings`,
      ctaLabel: noBlockers ? "Oordeel bekijken" : "Blokkade oplossen",
      targetHint: improveAction ? "Brengt je bij het herstel met de grootste impact." : "Brengt je bij de blokkades in het Releasecentrum.",
    },
    {
      id: "archive-saved",
      label: "Releasearchief opgeslagen",
      summary: hasArchive ? `${savedArchivesCount} releasearchief${savedArchivesCount === 1 ? "" : "s"} saved.` : "Nog geen opgeslagen releasearchief.",
      status: itemStatus(hasArchive),
      route: `/projects/${projectId}/release#saved-release-archives`,
      ctaLabel: hasArchive ? "Archief beoordelen" : "Archief opslaan",
      targetHint: "Brengt je bij de opgeslagen releasearchieven.",
    },
    {
      id: "readiness-proof-current",
      label: "Gereedheidsbewijs actueel",
      summary: readinessProofFreshness?.summary ?? "Er is nog geen gereedheidsbewijs bewaard.",
      status: itemStatus(readinessProofCurrent, Boolean(readinessProofFreshness && readinessProofFreshness.status !== "current")),
      route: `/projects/${projectId}/release#readiness-proof-freshness`,
      ctaLabel: readinessProofCurrent ? "Bewijs beoordelen" : "Bewijs verversen",
      targetHint: "Brengt je bij de versheid van het gereedheidsbewijs.",
    },
    {
      id: "metadata-complete",
      label: "Buildmetadata compleet",
      summary: `${providedBuildMetadataCount}/${totalBuildMetadataCount} buildmetadatavelden zijn aangeleverd.`,
      status: itemStatus(metadataComplete),
      route: `/projects/${projectId}/runtime#build-metadata`,
      ctaLabel: metadataComplete ? "Metadata beoordelen" : "Metadata toevoegen",
      targetHint: "Brengt je bij de metadata van de build-identiteit.",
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
    label: status === "tag-ready" ? "Checklist tagklaar" : status === "blocked" ? "Releasechecklist geblokkeerd" : "Releasechecklist vraagt actie",
    summary: status === "tag-ready"
      ? "Alle items van de checklist voor de releaseoperator zijn afgerond voor de definitieve tagbeoordeling."
      : `${items.length - doneCount} checklistitem${items.length - doneCount === 1 ? "" : "s"} hebben nog aandacht van de operator nodig vóór ze tagklaar zijn.`,
    doneCount,
    totalCount: items.length,
    nextItem,
    items,
  };
};
