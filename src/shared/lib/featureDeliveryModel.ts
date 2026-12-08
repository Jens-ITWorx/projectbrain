import type { ID } from "./model";

export interface FeatureDeliverySpec {
  version: number;
  problem: string;
  desiredOutcome: string;
  users: string[];
  goals: string[];
  nonGoals: string[];
  acceptanceCriteria: string[];
  implementationPlan: string[];
  risks: string[];
  validationCommands: string[];
  status: "draft" | "awaiting_approval" | "approved" | "executing" | "validating" | "pull_request_open" | "merged" | "verified" | "released" | "blocked" | "failed" | "cancelled" | "superseded";
  branch?: string;
  baseBranch?: string;
  repositoryId?: string;
  changedFiles: string[];
  progressNotes: string[];
  reviewFeedback?: string;
  headSha?: string;
  validationResults: FeatureValidationResult[];
  currentValidationResults?: FeatureValidationResult[];
  validationEvidence?: { provider: "gitea_actions"; runId: number; runNumber: number; url: string; workflowPath: string; headSha: string; conclusion: "success"; verifiedAt: string };
  sourceReviewEvidence?: {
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
  };
  pullRequest?: { number: number; url: string; title: string; state: string; mergedAt?: string; mergeCommitSha?: string };
  updatedBy: string;
  updatedAt: string;
}

export interface FeatureValidationResult {
  command: string;
  status: "passed" | "failed" | "not_run";
  summary?: string;
  provider?: string | null;
  headSha?: string;
  scope?: "current" | "historical" | "unbound";
}

export const getCurrentValidationResults = (spec: Pick<FeatureDeliverySpec, "headSha" | "currentValidationResults">) => {
  if (!spec.headSha || !spec.currentValidationResults) return undefined;
  const matching = spec.currentValidationResults.filter((result) => result.scope === "current" && result.headSha === spec.headSha);
  return matching.length || spec.currentValidationResults.length === 0 ? matching : undefined;
};

export const hasExactHeadValidationEvidence = (spec: Pick<FeatureDeliverySpec, "headSha" | "validationEvidence">) =>
  Boolean(spec.headSha && spec.validationEvidence && spec.validationEvidence.headSha === spec.headSha);

export const hasCurrentSourceReviewEvidence = (spec: Pick<FeatureDeliverySpec, "headSha" | "branch" | "baseBranch" | "sourceReviewEvidence" | "pullRequest">) => {
  const receipt = spec.sourceReviewEvidence;
  const pullRequest = spec.pullRequest;
  if (!receipt || receipt.provider !== "protected_source" || !spec.headSha || receipt.headSha !== spec.headSha || !spec.branch || receipt.branch !== spec.branch || !spec.baseBranch || receipt.defaultBranch !== spec.baseBranch || !pullRequest || pullRequest.state !== "merged") return false;
  if (receipt.pullRequestNumber !== pullRequest.number || !pullRequest.mergeCommitSha || receipt.mergeCommitSha !== pullRequest.mergeCommitSha || !pullRequest.mergedAt) return false;
  const receiptMergedAt = Date.parse(receipt.mergedAt);
  const pullRequestMergedAt = Date.parse(pullRequest.mergedAt);
  return Number.isFinite(receiptMergedAt) && receiptMergedAt === pullRequestMergedAt;
};

export interface FeatureDelivery {
  id: ID;
  projectId: ID;
  title: string;
  intent: string;
  priority: "critical" | "important" | "normal" | "low";
  approvalState: string;
  spec: FeatureDeliverySpec;
  createdAt: string;
  updatedAt: string;
}
