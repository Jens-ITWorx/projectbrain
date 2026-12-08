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
        title: replacement ? `Replace blocked proof: ${item.label}` : `Resolve release blocker: ${item.label}`,
        summary: item.summary,
        impact: `Improves ${dimension.label} and unblocks the final RC decision path.`,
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
      title: `Capture missing proof: ${capture.label}`,
      summary: capture.summary,
      impact: `Adds verified release evidence and improves ${dimension.label}.`,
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
      title: `Review proof: ${review.label}`,
      summary: review.summary,
      impact: `Adds an accepted/flagged/superseded decision and improves ${dimension.label}.`,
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
      title: "Save a release archive snapshot",
      summary: "Preserve the current RC verdict, proof list, tag checklist and build metadata as a release archive.",
      impact: `Completes ${dimension.label} and gives History a durable release record.`,
      route: `/projects/${projectId}/release`,
      ctaLabel: "Save archive snapshot",
      secondaryRoute: `/projects/${projectId}/history?proofFilter=release-proof&releaseEvidenceScope=operator`,
      secondaryLabel: "Inspect archive history",
      dimension,
    };
  }

  if (dimension.id === "build-metadata") {
    return {
      id: "improve-build-metadata",
      title: "Provide build metadata",
      summary: "Set release tag, commit, branch, build time and source env values before the final deploy build.",
      impact: `Improves ${dimension.label} so archives and release notes identify the exact build.`,
      route: `/projects/${projectId}/runtime`,
      ctaLabel: "Open runtime readiness",
      secondaryRoute: `/projects/${projectId}/history?proofFilter=release-proof`,
      secondaryLabel: "Review release proof",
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
    impact: `Improves ${dimension.label}.`,
    route: item.primaryRoute,
    ctaLabel: item.primaryActionLabel,
    secondaryRoute: item.secondaryRoute,
    secondaryLabel: item.secondaryActionLabel,
    command: item.command,
    dimension,
  };
};
