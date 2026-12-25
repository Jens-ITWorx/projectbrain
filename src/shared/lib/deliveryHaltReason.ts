import type { FeatureDeliverySpec, FeatureValidationResult } from "@/shared/lib/featureDeliveryModel";

export type DeliveryHaltReason = {
  /** What happened, in one sentence. */
  reason: string;
  /** What the owner can do about it. */
  next: string;
  pullRequestUrl?: string;
};

/**
 * Why blocked or failed work stopped, read from what the delivery itself recorded.
 * It never guesses: without a recorded cause it says so and points to the details.
 */
export const getDeliveryHaltReason = (
  spec: Pick<FeatureDeliverySpec, "status" | "pullRequest">,
  currentResults?: FeatureValidationResult[],
): DeliveryHaltReason | undefined => {
  if (spec.status !== "blocked" && spec.status !== "failed") return undefined;
  const pullRequest = spec.pullRequest;
  if (pullRequest && pullRequest.state === "closed" && !pullRequest.mergedAt) {
    return {
      reason: `Pull request #${pullRequest.number} is in Gitea gesloten zonder merge.`,
      next: "Is dit werk nog nodig, start dan een vervolgopdracht. Anders kun je deze opdracht laten rusten.",
      pullRequestUrl: pullRequest.url,
    };
  }
  const failed = currentResults?.filter((result) => result.status === "failed") ?? [];
  if (failed.length) {
    return {
      reason: `${failed.length} ${failed.length === 1 ? "controle mislukte" : "controles mislukten"} op de laatste versie.`,
      next: "Bekijk de mislukte controles hieronder en start een vervolgopdracht die ze oplost.",
      ...(pullRequest ? { pullRequestUrl: pullRequest.url } : {}),
    };
  }
  return {
    reason: "ProjectBrain heeft geen oorzaak vastgelegd voor deze stop.",
    next: "Open de technische details onderaan, of start een vervolgopdracht om het werk opnieuw op te pakken.",
    ...(pullRequest ? { pullRequestUrl: pullRequest.url } : {}),
  };
};
