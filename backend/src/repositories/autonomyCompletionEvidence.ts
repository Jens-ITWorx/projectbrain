const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const terminalStatuses = new Set(["merged", "verified", "released"]);

export type ProtectedSourceReviewEvidence = Readonly<{
  provider: "protected_source";
  repositoryId: number;
  policySha256: string;
  branch: string;
  defaultBranch: string;
  baseSha: string;
  pullRequestNumber: number;
  headSha: string;
  mergeCommitSha: string;
  mergedAt: string;
  verifiedAt: string;
}>;

export const isAutonomyDeliveryAssignmentAllowed = (
  item: { id: string; deliveryId?: string },
  delivery: { id: string; spec: { repositoryId?: string; branch?: string } },
  canonicalTarget?: { repositoryLinkId: string; branch: string },
) => item.deliveryId
  ? item.deliveryId === delivery.id
  : Boolean(canonicalTarget
    && delivery.spec.repositoryId === canonicalTarget.repositoryLinkId
    && delivery.spec.branch === canonicalTarget.branch);

type DeliveryCompletionEvidence = {
  status: string;
  headSha?: string;
  branch?: string;
  baseBranch?: string;
  validationEvidence?: { provider?: string; conclusion?: string; headSha?: string };
  sourceReviewEvidence?: ProtectedSourceReviewEvidence;
  pullRequest?: { number?: number; mergeCommitSha?: string; mergedAt?: string };
};

const isTimestamp = (value: string | undefined) => typeof value === "string" && Number.isFinite(Date.parse(value));

export const isProtectedSourceReviewEvidence = (value: unknown): value is ProtectedSourceReviewEvidence => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const receipt = value as Partial<ProtectedSourceReviewEvidence>;
  return receipt.provider === "protected_source"
    && Number.isSafeInteger(receipt.repositoryId) && Number(receipt.repositoryId) > 0
    && typeof receipt.policySha256 === "string" && /^[0-9a-f]{64}$/i.test(receipt.policySha256)
    && typeof receipt.branch === "string" && receipt.branch.trim().length > 0
    && typeof receipt.defaultBranch === "string" && receipt.defaultBranch.trim().length > 0
    && typeof receipt.baseSha === "string" && SHA.test(receipt.baseSha)
    && Number.isSafeInteger(receipt.pullRequestNumber) && Number(receipt.pullRequestNumber) > 0
    && typeof receipt.headSha === "string" && SHA.test(receipt.headSha)
    && typeof receipt.mergeCommitSha === "string" && SHA.test(receipt.mergeCommitSha)
    && isTimestamp(receipt.mergedAt)
    && isTimestamp(receipt.verifiedAt);
};

const validSourceReceipt = (delivery: DeliveryCompletionEvidence) => {
  const receipt = delivery.sourceReviewEvidence;
  const pullRequest = delivery.pullRequest;
  return Boolean(isProtectedSourceReviewEvidence(receipt)
    && receipt.branch === delivery.branch
    && receipt.defaultBranch === delivery.baseBranch
    && receipt.pullRequestNumber === pullRequest?.number
    && receipt.headSha === delivery.headSha
    && receipt.mergeCommitSha === pullRequest?.mergeCommitSha
    && receipt.mergedAt === pullRequest?.mergedAt);
};

/** Completion requires a merged delivery and an exact-head trusted CI or protected-source receipt. */
export const hasAutonomyDeliveryCompletionEvidence = (delivery: DeliveryCompletionEvidence) => {
  const pullRequest = delivery.pullRequest;
  if (!terminalStatuses.has(delivery.status)
      || !delivery.headSha || !SHA.test(delivery.headSha)
      || !Number.isSafeInteger(pullRequest?.number) || !pullRequest?.number
      || !pullRequest.mergeCommitSha || !SHA.test(pullRequest.mergeCommitSha)) return false;
  const actionEvidence = delivery.validationEvidence?.provider === "gitea_actions"
    && delivery.validationEvidence.conclusion === "success"
    && delivery.validationEvidence.headSha === delivery.headSha;
  return actionEvidence || validSourceReceipt(delivery);
};
