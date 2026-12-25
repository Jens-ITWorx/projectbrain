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
  go: "Go voor RC-tag",
  hold: "Wachten op beoordeling",
  blocked: "Niet taggen",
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
      blockers.push(`${item.label}: bewijs ontbreekt`);
      continue;
    }

    const review = reviewMap.get(item.record.id);
    const decision = review ? getReleaseEvidenceReviewDecision(review) : undefined;

    if (!decision) {
      warnings.push(`${item.label}: er is bewijs, maar geen beoordelingsbeslissing`);
      continue;
    }

    reviewedRequiredProof += 1;

    if (decision === "accepted") {
      acceptedReviews += 1;
      continue;
    }

    blockers.push(`${item.label}: beoordeling is ${releaseEvidenceReviewLabels[decision].toLowerCase()}`);
  }

  const decision: ReleaseRcDecision = blockers.length ? "blocked" : warnings.length ? "hold" : "go";

  return {
    decision,
    label: releaseRcDecisionLabels[decision],
    summary:
      decision === "go"
        ? "Alle vereiste RC-bewijscategorieën bestaan en hebben goedgekeurde beoordelingsbeslissingen."
        : decision === "hold"
          ? "Het vereiste bewijs bestaat, maar een of meer records hebben nog een expliciete beoordelingsbeslissing nodig."
          : "Het taggen van de RC is geblokkeerd door ontbrekend, gemarkeerd of vervangen releasebewijs.",
    nextAction:
      decision === "go"
        ? "Tag pas nadat je de huidige Tower-commit en de laatste operatornotitie hebt bevestigd."
        : decision === "hold"
          ? "Beoordeel elk vereist bewijsrecord en markeer het als goedgekeurd, gemarkeerd of vervangen."
          : "Los blokkades op, leg waar nodig vervangend bewijs vast en voer de smoketest van de releaseoperator opnieuw uit.",
    blockers,
    warnings,
    acceptedReviews,
    reviewedRequiredProof,
    requiredProof: requiredItems.length,
  };
};
