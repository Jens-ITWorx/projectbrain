import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import {
  buildReleaseEvidenceReviewMap,
  getReleaseEvidenceReviewDecision,
  releaseEvidenceReviewLabels,
} from "@/shared/lib/releaseEvidenceReview";
import { buildReleaseSignoffCapturePayload, type ReleaseSignoffItem } from "@/shared/lib/releaseSignoff";

export type ReleaseCenterGuidanceStatus = "capture" | "review" | "replace" | "ready";

export type ReleaseCenterGuidanceItem = {
  id: string;
  label: string;
  status: ReleaseCenterGuidanceStatus;
  badge: string;
  summary: string;
  primaryActionLabel: string;
  primaryRoute: string;
  secondaryActionLabel?: string;
  secondaryRoute?: string;
  command?: string;
  proofTitle?: string;
};

const guidanceCopy: Record<ReleaseCenterGuidanceStatus, Pick<ReleaseCenterGuidanceItem, "badge" | "primaryActionLabel">> = {
  capture: {
    badge: "Bewijs vastleggen",
    primaryActionLabel: "Bewijs vastleggen",
  },
  review: {
    badge: "Beoordeling nodig",
    primaryActionLabel: "Bewijs beoordelen",
  },
  replace: {
    badge: "Bewijs vervangen",
    primaryActionLabel: "Vervanging vastleggen",
  },
  ready: {
    badge: "Ready",
    primaryActionLabel: "Bewijs openen",
  },
};

const historyRoute = (projectId: string, recordId: string) =>
  `/projects/${projectId}/history?proofFilter=release-proof&entryId=${encodeURIComponent(`release-evidence:${recordId}`)}`;

export const buildReleaseCenterGuidance = (
  projectId: string,
  items: ReleaseSignoffItem[],
  records: RealReleaseEvidenceRecord[],
  publicBaseUrl: string,
): ReleaseCenterGuidanceItem[] => {
  const reviewMap = buildReleaseEvidenceReviewMap(records);

  return items.filter((item) => item.required).map((item) => {
    if (!item.record) {
      const capturePreview = buildReleaseSignoffCapturePayload(projectId, item.id, publicBaseUrl);
      return {
        id: item.id,
        label: item.label,
        status: "capture",
        badge: guidanceCopy.capture.badge,
        summary: `${item.detail} Leg dit vast als gecontroleerd releasebewijs vóór het taggen van de RC.`,
        primaryActionLabel: guidanceCopy.capture.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Bewijstijdlijn openen",
        secondaryRoute: `/projects/${projectId}/history?proofFilter=release-proof`,
        command: capturePreview?.command,
        proofTitle: capturePreview?.title,
      };
    }

    const review = reviewMap.get(item.record.id);
    const decision = review ? getReleaseEvidenceReviewDecision(review) : undefined;

    if (!decision) {
      return {
        id: item.id,
        label: item.label,
        status: "review",
        badge: guidanceCopy.review.badge,
        summary: `${item.record.title} bestaat, maar heeft nog een expliciete beslissing nodig: goedgekeurd, gemarkeerd of vervangen.`,
        primaryActionLabel: guidanceCopy.review.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Bewijsgeschiedenis openen",
        secondaryRoute: historyRoute(projectId, item.record.id),
        command: item.record.command,
        proofTitle: item.record.title,
      };
    }

    if (decision !== "accepted") {
      return {
        id: item.id,
        label: item.label,
        status: "replace",
        badge: guidanceCopy.replace.badge,
        summary: `${item.record.title} is gemarkeerd als ${releaseEvidenceReviewLabels[decision].toLowerCase()}. Leg vervangend bewijs vast of los de opvolging van de beoordeling op.`,
        primaryActionLabel: guidanceCopy.replace.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Beoordelingsbewijs openen",
        secondaryRoute: historyRoute(projectId, review.id),
        command: item.record.command,
        proofTitle: item.record.title,
      };
    }

    return {
      id: item.id,
      label: item.label,
      status: "ready",
      badge: guidanceCopy.ready.badge,
      summary: `${item.record.title} bestaat en heeft een goedgekeurde beoordelingsbeslissing.`,
      primaryActionLabel: guidanceCopy.ready.primaryActionLabel,
      primaryRoute: historyRoute(projectId, item.record.id),
      secondaryActionLabel: "Beoordelingsbewijs openen",
      secondaryRoute: historyRoute(projectId, review.id),
      command: item.record.command,
      proofTitle: item.record.title,
    };
  });
};
