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
    badge: "Capture proof",
    primaryActionLabel: "Capture proof",
  },
  review: {
    badge: "Review needed",
    primaryActionLabel: "Review proof",
  },
  replace: {
    badge: "Replace proof",
    primaryActionLabel: "Capture replacement",
  },
  ready: {
    badge: "Ready",
    primaryActionLabel: "Open proof",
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
        summary: `${item.detail} Capture this as verified release evidence before RC tagging.`,
        primaryActionLabel: guidanceCopy.capture.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Open proof timeline",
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
        summary: `${item.record.title} exists, but it still needs an explicit accepted, flagged or superseded review decision.`,
        primaryActionLabel: guidanceCopy.review.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Open proof history",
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
        summary: `${item.record.title} was marked ${releaseEvidenceReviewLabels[decision].toLowerCase()}. Capture replacement proof or resolve the review follow-up.`,
        primaryActionLabel: guidanceCopy.replace.primaryActionLabel,
        primaryRoute: `/projects/${projectId}/runtime#release-evidence`,
        secondaryActionLabel: "Open review receipt",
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
      summary: `${item.record.title} exists and has an accepted review decision.`,
      primaryActionLabel: guidanceCopy.ready.primaryActionLabel,
      primaryRoute: historyRoute(projectId, item.record.id),
      secondaryActionLabel: "Open review receipt",
      secondaryRoute: historyRoute(projectId, review.id),
      command: item.record.command,
      proofTitle: item.record.title,
    };
  });
};
