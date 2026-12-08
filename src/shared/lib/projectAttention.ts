import type { Initiative, ReviewQueueItem } from "@/shared/lib/model";

type ReviewItemWithRuntimeStatus = ReviewQueueItem & { reviewStatus?: string };

export const isPendingReviewItem = (item: ReviewItemWithRuntimeStatus) =>
  item.attentionRequired !== false &&
  (item.reviewStatus ?? item.attribution?.approvalState ?? "pending") === "pending";

export const isActionableInitiative = (initiative: Initiative) =>
  initiative.approvalState === "pending" || initiative.approvalState === "blocked";

export const getReviewAttentionReason = (item: ReviewItemWithRuntimeStatus) => {
  if (["risk", "decision candidate", "open question", "architecture conflict"].includes(item.type)) {
    return "Menselijke keuze nodig: dit verandert risico-, scope- of productafspraken.";
  }
  if (["memory rule", "documentation update"].includes(item.type)) {
    return "Bevestiging nodig: dit voorstel verandert blijvende projectkennis die volgende opdrachten stuurt.";
  }
  return "Bevestiging nodig voordat dit voorstel als blijvende projectwaarheid wordt gebruikt.";
};

export const getCurrentProjectHumanBlocker = (autoState: { projectId: string; state: { blocker?: { kind: string; reason: string } | null } } | undefined, projectId: string | undefined) =>
  autoState?.projectId === projectId && autoState.state.blocker?.kind === "human" ? autoState.state.blocker : undefined;

export const getInitiativeAttentionReason = (initiative: Initiative) =>
  initiative.approvalState === "blocked"
    ? "Herstelkeuze nodig: ProjectBrain kan deze opdracht niet veilig zelfstandig vervolgen."
    : "Beslissing nodig: dit is een product-, scope- of verhoogde risicokeuze; normale technische uitvoering wordt automatisch afgehandeld.";

export type ProjectAttentionSummary = {
  reviewItems: ReviewItemWithRuntimeStatus[];
  decisionItems: Initiative[];
  blockedItems: Initiative[];
  total: number;
};

/**
 * The single user-facing definition of project attention.
 *
 * Rejected work is already decided and proposed work that is already approved is
 * not actionable. Only pending knowledge reviews and initiatives that explicitly
 * need a decision or recovery action belong in the inbox.
 */
export const getProjectAttentionSummary = ({
  initiatives,
  reviewItems,
}: {
  initiatives: Initiative[];
  reviewItems: ReviewItemWithRuntimeStatus[];
}): ProjectAttentionSummary => {
  const pendingReviews = Array.from(new Map(reviewItems.filter(isPendingReviewItem).map((item) => [item.id, item])).values());
  const actionableInitiatives = Array.from(new Map(initiatives
    .filter((initiative) => !initiative.reviewItemId && isActionableInitiative(initiative))
    .map((initiative) => [initiative.id, initiative])).values());
  const blockedItems = actionableInitiatives.filter((initiative) => initiative.approvalState === "blocked");
  const decisionItems = actionableInitiatives.filter((initiative) => initiative.approvalState !== "blocked");

  return {
    reviewItems: pendingReviews,
    decisionItems,
    blockedItems,
    total: pendingReviews.length + actionableInitiatives.length,
  };
};
