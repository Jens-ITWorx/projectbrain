import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import {
  buildReleaseEvidenceReviewMap,
  getReleaseEvidenceReviewDecision,
  releaseEvidenceReviewLabels,
} from "@/shared/lib/releaseEvidenceReview";
import { buildReleaseSignoff } from "@/shared/lib/releaseSignoff";

export type ReleaseRcDecision = "go" | "hold" | "blocked";

export type ReleaseRcGoNoGoSummary = {
  decision: ReleaseRcDecision;
  label: string;
  summary: string;
  nextAction: string;
  blockers: string[];
  warnings: string[];
  acceptedReviews: number;
  reviewedRequiredProof: number;
  requiredProof: number;
};

export const releaseRcDecisionLabels: Record<ReleaseRcDecision, string> = {
  go: "Go for RC tag",
  hold: "Hold for review",
  blocked: "Do not tag",
};

export const buildReleaseRcGoNoGo = (records: RealReleaseEvidenceRecord[]): ReleaseRcGoNoGoSummary => {
  const signoff = buildReleaseSignoff(records);
  const reviewMap = buildReleaseEvidenceReviewMap(records);
  const requiredItems = signoff.items.filter((item) => item.required);
  const blockers: string[] = [];
  const warnings: string[] = [];
  let acceptedReviews = 0;
  let reviewedRequiredProof = 0;

  for (const item of requiredItems) {
    if (!item.record) {
      blockers.push(`${item.label}: missing proof`);
      continue;
    }

    const review = reviewMap.get(item.record.id);
    const decision = review ? getReleaseEvidenceReviewDecision(review) : undefined;

    if (!decision) {
      warnings.push(`${item.label}: proof exists but has no review decision`);
      continue;
    }

    reviewedRequiredProof += 1;

    if (decision === "accepted") {
      acceptedReviews += 1;
      continue;
    }

    blockers.push(`${item.label}: review is ${releaseEvidenceReviewLabels[decision].toLowerCase()}`);
  }

  const decision: ReleaseRcDecision = blockers.length ? "blocked" : warnings.length ? "hold" : "go";

  return {
    decision,
    label: releaseRcDecisionLabels[decision],
    summary:
      decision === "go"
        ? "All required RC proof categories exist and have accepted review decisions."
        : decision === "hold"
          ? "Required proof exists, but one or more records still need an explicit review decision."
          : "RC tagging is blocked by missing, flagged or superseded release proof.",
    nextAction:
      decision === "go"
        ? "Tag only after confirming the current Tower commit and final operator note."
        : decision === "hold"
          ? "Review each required proof record and mark it accepted, flagged or superseded."
          : "Resolve blockers, capture replacement proof where needed and rerun the release operator smoke.",
    blockers,
    warnings,
    acceptedReviews,
    reviewedRequiredProof,
    requiredProof: requiredItems.length,
  };
};
