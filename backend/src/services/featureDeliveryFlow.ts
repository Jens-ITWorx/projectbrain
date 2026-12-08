import type { FeatureDeliveryDto } from "../repositories/featureDeliveryRepository.js";
import { GiteaApiError, type GiteaClient } from "../integrations/gitea/client.js";
import { assertCurrentLocalReport } from "./deliveryMergeValidation.js";

export const cleanupDeliveryBranch = async (client: GiteaClient, repository: { owner: string; repository: string }, branch: string, expectedHead: string, enabled: boolean) => {
  if (!enabled) return { branchDeleted: false };
  try {
    const current = await client.getBranch(repository.owner, repository.repository, branch);
    if (current.commit.id !== expectedHead) return { branchDeleted: false, branchCleanupError: "FEATURE_DELIVERY_MERGE_HEAD_CONFLICT" };
    await client.deleteBranch(repository.owner, repository.repository, branch);
    return { branchDeleted: true };
  } catch (error) {
    if (error instanceof GiteaApiError && error.status === 404) return { branchDeleted: true };
    return { branchDeleted: false, branchCleanupError: error instanceof GiteaApiError ? error.code : "BRANCH_CLEANUP_FAILED" };
  }
};

export const canRepairFeatureDelivery = (status: string) => ["executing", "validating", "pull_request_open"].includes(status);

export const assertDeliveryWriteAllowed = async (delivery: FeatureDeliveryDto, branch: string, client: GiteaClient, repository: { owner: string; repository: string; defaultBranch: string }) => {
  if (delivery.approvalState !== "approved" || delivery.spec.branch !== branch || !canRepairFeatureDelivery(delivery.spec.status)) throw new Error("FEATURE_DELIVERY_WRITE_FORBIDDEN");
  if (delivery.spec.pullRequest) {
    const pr = await client.getPullRequest(repository.owner, repository.repository, delivery.spec.pullRequest.number);
    if (pr.merged || pr.state !== "open" || pr.head.ref !== branch || pr.base.ref !== repository.defaultBranch) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_NOT_WRITABLE");
  }
};

export const deliveryContinuation = (delivery: FeatureDeliveryDto, validationMode: "ci_v1" | "protected_source" | "unknown" = "unknown") => {
  const { spec } = delivery;
  if (["superseded", "cancelled"].includes(spec.status)) return { action: "reload_project_context", detail: "This delivery is no longer active. Its retained history explains why; do not recreate its removed branch." };
  if (["merged", "verified", "released"].includes(spec.status)) return { action: "report_success", detail: "Merge is recorded. Verify the requested result and report this delivery_id to the active work lease." };
  if (delivery.approvalState !== "approved") return { action: "owner_decision", detail: "Resolve the existing delivery's actual approval decision; do not create a replacement plan." };
  if (!spec.branch) return { action: "start_feature_delivery", detail: "Start this existing approved delivery on one isolated branch." };
  if (validationMode === "protected_source") {
    try { assertCurrentLocalReport(delivery, spec.headSha ?? ""); }
    catch { return { action: "validate_existing_branch", detail: "Run proportionate local or isolated tests on this existing branch and record_feature_validation against its observed current head. Report missing lab checks as not_run. Do not start runners or Actions and do not invent execution evidence." }; }
    if (!spec.pullRequest) return { action: "complete_feature_delivery", detail: "Open the normal PR using the trusted protected-source policy and recorded local checks. Native protection, current-head reviews, security and target gates remain required." };
    return { action: "merge_feature_delivery", detail: "Refresh current head and native PR protection/reviews, then merge this existing PR with expected_head_sha. This source merge does not establish deployment or lab acceptance; no Actions evidence is required." };
  }
  if (validationMode === "unknown") return { action: "inspect_validation_policy", detail: "Read the trusted repository validation policy before choosing checks. Missing CI status is not permission to select protected-source mode." };
  if (!spec.validationEvidence) return { action: "validate_existing_branch", detail: "Resume this branch. Inspect failed-job evidence, repair the cause, run managed validation and sync_feature_validation for its current head." };
  if (!spec.pullRequest) return { action: "complete_feature_delivery", detail: "Open the PR using current verified evidence, then continue to required PR checks and merge." };
  return { action: "merge_feature_delivery", detail: "Refresh the branch head, sync current evidence, wait for required PR checks and merge this PR with expected_head_sha. Repair failures on this same branch. An open PR is not completion." };
};
