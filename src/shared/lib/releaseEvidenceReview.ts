import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import type { ReleaseEvidenceCapturePayload } from "@/shared/lib/releaseEvidence";

export type ReleaseEvidenceReviewDecision = "accepted" | "flagged" | "superseded";

export type ReleaseEvidenceReviewDraft = {
  decision: ReleaseEvidenceReviewDecision;
  note: string;
  followUp?: string;
  reviewer?: string;
};

export type ReleaseEvidenceReviewRecord = RealReleaseEvidenceRecord & {
  metadata: Record<string, unknown>;
};

export const releaseEvidenceReviewLabels: Record<ReleaseEvidenceReviewDecision, string> = {
  accepted: "Accepted",
  flagged: "Flagged",
  superseded: "Superseded",
};

export const releaseEvidenceReviewDescriptions: Record<ReleaseEvidenceReviewDecision, string> = {
  accepted: "Proof was reviewed and can be used for RC signoff.",
  flagged: "Proof needs follow-up before it should be trusted for release.",
  superseded: "Proof was replaced by newer or better release evidence.",
};

const readStringMetadata = (metadata: Record<string, unknown> | undefined, key: string) => {
  const value = metadata?.[key];
  return typeof value === "string" ? value : undefined;
};

export const isReleaseEvidenceReviewRecord = (
  record: RealReleaseEvidenceRecord,
): record is ReleaseEvidenceReviewRecord =>
  record.kind === "operator_note" &&
  record.source.startsWith("release-evidence-review-") &&
  Boolean(readStringMetadata(record.metadata, "reviewedEvidenceId"));

export const getReleaseEvidenceReviewDecision = (
  record: RealReleaseEvidenceRecord,
): ReleaseEvidenceReviewDecision | undefined => {
  const decision = readStringMetadata(record.metadata, "reviewDecision");
  return decision === "accepted" || decision === "flagged" || decision === "superseded" ? decision : undefined;
};

export const buildReleaseEvidenceReviewMap = (records: RealReleaseEvidenceRecord[]) => {
  const reviewMap = new Map<string, ReleaseEvidenceReviewRecord>();
  const reviews = records
    .filter(isReleaseEvidenceReviewRecord)
    .sort((left, right) => new Date(left.capturedAt).getTime() - new Date(right.capturedAt).getTime());

  for (const review of reviews) {
    const reviewedEvidenceId = readStringMetadata(review.metadata, "reviewedEvidenceId");
    if (reviewedEvidenceId) reviewMap.set(reviewedEvidenceId, review);
  }

  return reviewMap;
};

export const buildReleaseEvidenceReviewPayload = (
  projectId: string,
  record: RealReleaseEvidenceRecord,
  draft: ReleaseEvidenceReviewDraft,
  publicBaseUrl: string,
): ReleaseEvidenceCapturePayload => {
  const reviewer = draft.reviewer?.trim() || "operator";
  const note = draft.note.trim();
  const followUp = draft.followUp?.trim();
  const decisionLabel = releaseEvidenceReviewLabels[draft.decision].toLowerCase();

  return {
    kind: "operator_note",
    title: `Release evidence ${decisionLabel}: ${record.title}`,
    summary: [
      `Operator reviewed release evidence ${record.id} as ${decisionLabel}.`,
      note ? `Note: ${note}` : undefined,
      followUp ? `Follow-up: ${followUp}` : undefined,
    ].filter(Boolean).join(" "),
    status: draft.decision === "superseded" ? "superseded" : draft.decision === "flagged" ? "captured" : "verified",
    outputText: note || releaseEvidenceReviewDescriptions[draft.decision],
    route: `${publicBaseUrl}/projects/${projectId}/history?proofFilter=release-proof&entryId=${encodeURIComponent(`release-evidence:${record.id}`)}`,
    source: `release-evidence-review-${draft.decision}`,
    confidence: draft.decision === "accepted" ? 100 : draft.decision === "flagged" ? 70 : 80,
    evidenceStrength: draft.decision === "accepted" ? "verified" : "medium",
    verificationState: draft.decision === "accepted" ? "verified" : "blocked",
    createdBy: reviewer,
    verifiedBy: reviewer,
    metadata: {
      projectId,
      reviewedEvidenceId: record.id,
      reviewedEvidenceTitle: record.title,
      reviewDecision: draft.decision,
      reviewerNote: note,
      followUp: followUp ?? "",
      reviewSource: "rc81-release-evidence-review-actions",
    },
  };
};
