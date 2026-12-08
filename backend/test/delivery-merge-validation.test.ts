import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../src/config/env.js";
import type { GiteaClient } from "../src/integrations/gitea/client.js";
import type { LinkedRepository } from "../src/integrations/gitea/service.js";
import type { FeatureDeliveryDto } from "../src/repositories/featureDeliveryRepository.js";

const policy = vi.hoisted(() => ({ resolveDeliveryMergePolicy: vi.fn(), assertProtectedSourceBranch: vi.fn(), assertProtectedSourcePullRequest: vi.fn() }));
vi.mock("../src/integrations/gitea/mergePolicy.js", () => policy);
import { validateDeliveryForReview, validateDeliveryForMerge } from "../src/services/deliveryMergeValidation.js";

const head = "a".repeat(40);
const link = { owner: "Jens", repository: "Phoenix", fullName: "Jens/Phoenix", defaultBranch: "main" } as LinkedRepository;
const delivery = () => ({ spec: { headSha: head, validationResults: [], currentValidationResults: [
  { command: "local tests", provider: null, status: "passed", headSha: head, scope: "current" },
  { command: "actual lab", provider: null, status: "not_run", headSha: head, scope: "current" },
] } }) as FeatureDeliveryDto;
const client = { listActionRuns: vi.fn(), waitForRequiredPullRequestChecks: vi.fn() } as unknown as GiteaClient;

beforeEach(() => {
  vi.resetAllMocks();
  policy.resolveDeliveryMergePolicy.mockResolvedValue({ validationMode: "protected_source", policySha256: "b".repeat(64) });
  policy.assertProtectedSourceBranch.mockResolvedValue({ defaultBranchSha: "c".repeat(40) });
  policy.assertProtectedSourcePullRequest.mockResolvedValue({ baseSha: "c".repeat(40), headSha: head });
});

describe("runnerless delivery gates", () => {
  it("uses the trusted protected-source branch policy without Actions evidence or calls", async () => {
    const result = await validateDeliveryForReview({} as AppEnv, client, link, delivery(), "projectbrain/change", head);
    expect(result.validationMode).toBe("protected_source");
    expect(result.baseSha).toBe("c".repeat(40));
    expect(policy.assertProtectedSourceBranch).toHaveBeenCalled();
    expect(client.listActionRuns).not.toHaveBeenCalled();
    expect(client.waitForRequiredPullRequestChecks).not.toHaveBeenCalled();
  });

  it("retains native protection and review denial at merge", async () => {
    policy.assertProtectedSourcePullRequest.mockRejectedValue(new Error("GITEA_SOURCE_REVIEW_REQUIRED"));
    await expect(validateDeliveryForMerge({} as AppEnv, client, link, delivery(), "projectbrain/change", head, 12))
      .rejects.toThrow("GITEA_SOURCE_REVIEW_REQUIRED");
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });

  it.each(["stale", "unbound", "failed", "missing", "not_run"])("denies %s reported checks", async (mutation) => {
    const value = delivery();
    if (mutation === "stale") value.spec.headSha = "b".repeat(40);
    if (mutation === "unbound") value.spec.currentValidationResults![0].headSha = undefined;
    if (mutation === "failed") value.spec.currentValidationResults![0].status = "failed";
    if (mutation === "missing") value.spec.currentValidationResults = [];
    if (mutation === "not_run") value.spec.currentValidationResults![0].status = "not_run";
    await expect(validateDeliveryForReview({} as AppEnv, client, link, value, "projectbrain/change", head))
      .rejects.toThrow("FEATURE_DELIVERY_LOCAL_REPORT_REQUIRED");
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });

  it.each(["gitea_actions", "protected_source", undefined])("denies provider %s as a local-check substitute", async (provider) => {
    const value = delivery();
    Object.assign(value.spec.currentValidationResults![0], { provider });
    await expect(validateDeliveryForReview({} as AppEnv, client, link, value, "projectbrain/change", head))
      .rejects.toThrow("FEATURE_DELIVERY_LOCAL_REPORT_REQUIRED");
    expect(policy.assertProtectedSourceBranch).not.toHaveBeenCalled();
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });

  it("does not let a delivery payload opt an unlisted repository out of CI", async () => {
    policy.resolveDeliveryMergePolicy.mockResolvedValue({ validationMode: "ci_v1" });
    const value = { ...delivery(), validationMode: "protected_source" };
    await expect(validateDeliveryForReview({} as AppEnv, client, link, value, "projectbrain/change", head))
      .rejects.toThrow("FEATURE_DELIVERY_CI_EVIDENCE_REQUIRED");
    expect(policy.assertProtectedSourceBranch).not.toHaveBeenCalled();
  });
});
