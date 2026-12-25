import type { ReleaseCenterGuidanceItem } from "@/shared/lib/releaseCenterGuidance";
import type { ReleaseCenterQualityDimension, ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";

export type ReleaseCenterImproveAction = {
  id: string;
  title: string;
  summary: string;
  impact: string;
  route: string;
  ctaLabel: string;
  secondaryRoute?: string;
  secondaryLabel?: string;
  command?: string;
  dimension: ReleaseCenterQualityDimension;
};

const dimensionPriority: Record<string, number> = {
  "release-blockers": 100,
  "proof-completeness": 90,
  "review-coverage": 80,
  "archive-state": 70,
  "build-metadata": 60,
};

const firstGuidanceFor = (guidanceItems: ReleaseCenterGuidanceItem[], statuses: ReleaseCenterGuidanceItem["status"][]) =>
  guidanceItems.find((item) => statuses.includes(item.status));

const lowestOpenDimension = (qualityScore: ReleaseCenterQualityScore) =>
  [...qualityScore.dimensions]
    .filter((dimension) => dimension.score < dimension.maxScore)
    .sort((left, right) => {
      const leftMissingRatio = (left.maxScore - left.score) / left.maxScore;
      const rightMissingRatio = (right.maxScore - right.score) / right.maxScore;
      if (rightMissingRatio !== leftMissingRatio) return rightMissingRatio - leftMissingRatio;
      return (dimensionPriority[right.id] ?? 0) - (dimensionPriority[left.id] ?? 0);
    })[0];

export const buildReleaseCenterImproveAction = (
  projectId: string,
  qualityScore: ReleaseCenterQualityScore,
  guidanceItems: ReleaseCenterGuidanceItem[],
): ReleaseCenterImproveAction | undefined => {
  const dimension = lowestOpenDimension(qualityScore);
  if (!dimension) return undefined;

  const replacement = firstGuidanceFor(guidanceItems, ["replace"]);
  const capture = firstGuidanceFor(guidanceItems, ["capture"]);
  const review = firstGuidanceFor(guidanceItems, ["review"]);

  if (dimension.id === "release-blockers") {
    const item = replacement ?? capture ?? review;
    if (item) {
      return {
        id: `improve-${dimension.id}-${item.id}`,
        title: replacement ? `Geblokkeerd bewijs vervangen: ${item.label}` : `Releaseblokkade oplossen: ${item.label}`,
        summary: item.summary,
        impact: `Verbetert ${dimension.label} en maakt het pad naar de definitieve RC-beslissing vrij.`,
        route: item.primaryRoute,
        ctaLabel: item.primaryActionLabel,
        secondaryRoute: item.secondaryRoute,
        secondaryLabel: item.secondaryActionLabel,
        command: item.command,
        dimension,
      };
    }
  }

  if (dimension.id === "proof-completeness" && capture) {
    return {
      id: `improve-${dimension.id}-${capture.id}`,
      title: `Ontbrekend bewijs vastleggen: ${capture.label}`,
      summary: capture.summary,
      impact: `Voegt gecontroleerd releasebewijs toe en verbetert ${dimension.label}.`,
      route: capture.primaryRoute,
      ctaLabel: capture.primaryActionLabel,
      secondaryRoute: capture.secondaryRoute,
      secondaryLabel: capture.secondaryActionLabel,
      command: capture.command,
      dimension,
    };
  }

  if (dimension.id === "review-coverage" && review) {
    return {
      id: `improve-${dimension.id}-${review.id}`,
      title: `Bewijs beoordelen: ${review.label}`,
      summary: review.summary,
      impact: `Voegt een beslissing (goedgekeurd, gemarkeerd of vervangen) toe en verbetert ${dimension.label}.`,
      route: review.primaryRoute,
      ctaLabel: review.primaryActionLabel,
      secondaryRoute: review.secondaryRoute,
      secondaryLabel: review.secondaryActionLabel,
      command: review.command,
      dimension,
    };
  }

  if (dimension.id === "archive-state") {
    return {
      id: "improve-archive-state",
      title: "Releasearchief opslaan",
      summary: "Bewaar het huidige RC-oordeel, de bewijslijst, de tagchecklist en de buildmetadata als releasearchief.",
      impact: `Voltooit ${dimension.label} en geeft Geschiedenis een duurzaam releaserecord.`,
      route: `/projects/${projectId}/release`,
      ctaLabel: "Archiefmomentopname opslaan",
      secondaryRoute: `/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator`,
      secondaryLabel: "Archiefgeschiedenis bekijken",
      dimension,
    };
  }

  if (dimension.id === "build-metadata") {
    return {
      id: "improve-build-metadata",
      title: "Buildmetadata aanleveren",
      summary: "Stel releasetag, commit, branch, buildtijd en bronomgevingswaarden in vóór de definitieve deploybuild.",
      impact: `Verbetert ${dimension.label} zodat archieven en releasenotities de exacte build identificeren.`,
      route: `/projects/${projectId}/runtime`,
      ctaLabel: "Gereedheid van het systeem openen",
      secondaryRoute: `/projects/${projectId}/history?proofFilter=release-proof`,
      secondaryLabel: "Releasebewijs beoordelen",
      command: "VITE_PROJECTBRAIN_RELEASE_TAG=rc-x VITE_PROJECTBRAIN_COMMIT=$(git rev-parse --short HEAD) pnpm run build",
      dimension,
    };
  }

  const item = capture ?? review ?? replacement;
  if (!item) return undefined;

  return {
    id: `improve-${dimension.id}-${item.id}`,
    title: item.label,
    summary: item.summary,
    impact: `Verbetert ${dimension.label}.`,
    route: item.primaryRoute,
    ctaLabel: item.primaryActionLabel,
    secondaryRoute: item.secondaryRoute,
    secondaryLabel: item.secondaryActionLabel,
    command: item.command,
    dimension,
  };
};
