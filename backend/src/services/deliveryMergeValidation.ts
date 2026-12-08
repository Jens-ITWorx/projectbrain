import type { AppEnv } from "../config/env.js";
import type { GiteaClient } from "../integrations/gitea/client.js";
import { assertProtectedSourceBranch, assertProtectedSourcePullRequest, resolveDeliveryMergePolicy } from "../integrations/gitea/mergePolicy.js";
import { assertSuccessfulActionRuns, assertSuccessfulPullRequestFullActionRun } from "../integrations/gitea/policy.js";
import type { LinkedRepository } from "../integrations/gitea/service.js";
import { assertFeatureDeliveryActionEvidence, type FeatureDeliveryDto } from "../repositories/featureDeliveryRepository.js";

/** Reports remain client-reported local evidence, never server-verified Actions.
 * Authority to omit Actions comes exclusively from operator repository policy.
 * NOT_RUN lab checks remain visible and never become a lab or release claim.
 */
export const assertCurrentLocalReport = (delivery: FeatureDeliveryDto, headSha: string) => {
  const reports = delivery.spec.currentValidationResults;
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(headSha)
      || delivery.spec.headSha !== headSha || !reports?.length
      || !reports.some((report) => report.provider === null && report.status === "passed")
      || reports.some((report) => report.headSha !== headSha || report.scope !== "current" || report.status === "failed")) {
    throw new Error("FEATURE_DELIVERY_LOCAL_REPORT_REQUIRED");
  }
};

export const validateDeliveryForReview = async (
  env: AppEnv, client: GiteaClient, link: LinkedRepository, delivery: FeatureDeliveryDto,
  branch: string, headSha: string,
) => {
  const policy = await resolveDeliveryMergePolicy(env, client, link);
  if (policy.validationMode === "protected_source") {
    assertCurrentLocalReport(delivery, headSha);
    const protection = await assertProtectedSourceBranch(client, link, policy);
    return { ...policy, headSha, baseSha: protection.defaultBranchSha };
  }
  if ((delivery.spec.currentValidationResults ?? delivery.spec.validationResults).some((report) => report.status === "failed")) throw new Error("FEATURE_DELIVERY_VALIDATION_FAILED");
  assertFeatureDeliveryActionEvidence(delivery.spec.validationEvidence, headSha);
  const runs = await client.listActionRuns(link.owner, link.repository, { branch, headSha, limit: 30 });
  assertSuccessfulActionRuns(runs.workflow_runs, branch, headSha);
  return { ...policy, headSha, baseSha: undefined };
};

export const validateDeliveryForMerge = async (
  env: AppEnv, client: GiteaClient, link: LinkedRepository, delivery: FeatureDeliveryDto,
  branch: string, headSha: string, number: number,
) => {
  const policy = await resolveDeliveryMergePolicy(env, client, link);
  if (policy.validationMode === "protected_source") {
    assertCurrentLocalReport(delivery, headSha);
    const protectedPullRequest = await assertProtectedSourcePullRequest(client, link, number, headSha, policy, branch);
    return { ...policy, headSha, baseSha: protectedPullRequest.baseSha };
  }
  if ((delivery.spec.currentValidationResults ?? delivery.spec.validationResults).some((report) => report.status === "failed")) throw new Error("FEATURE_DELIVERY_VALIDATION_FAILED");
  assertFeatureDeliveryActionEvidence(delivery.spec.validationEvidence, headSha);
  const runs = await client.listActionRuns(link.owner, link.repository, { branch, headSha, pullRequestNumber: number, limit: 30 });
  assertSuccessfulPullRequestFullActionRun(runs.workflow_runs, branch, headSha, number);
  await client.waitForRequiredPullRequestChecks(link.owner, link.repository, link.defaultBranch, headSha);
  return { ...policy, headSha, baseSha: undefined };
};
