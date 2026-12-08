import { describe, expect, it } from "vitest";
import type { FeatureDelivery } from "./featureDeliveryModel";
import { getValidationSyncMessage } from "./validationSyncPresentation";

const delivery = (headSha: string, extras: Partial<FeatureDelivery["spec"]> = {}): FeatureDelivery => ({
  id: "delivery-1", projectId: "project-1", title: "Delivery", intent: "Implement",
  priority: "normal", approvalState: "approved", createdAt: "now", updatedAt: "now",
  spec: {
    version: 1, problem: "problem", desiredOutcome: "outcome", users: [], goals: [], nonGoals: [], acceptanceCriteria: [], implementationPlan: [], risks: [], validationCommands: [], status: "validating", branch: "feature/change", baseBranch: "main", headSha, changedFiles: [], progressNotes: [], validationResults: [], updatedBy: "test", updatedAt: "now", ...extras,
  },
});

describe("validation sync presentation", () => {
  it("uses fresh protected-source policy response before stale Actions evidence", () => {
    const result = {
      validationPolicy: { validationMode: "protected_source" as const, policySha256: "new-policy" },
      branch: "feature/change", headSha: "head-b",
      delivery: delivery("head-a", { validationEvidence: { provider: "gitea_actions", runId: 4, runNumber: 4, url: "https://example.test/run/4", workflowPath: ".gitea/workflows/ci.yml", headSha: "head-a", conclusion: "success", verifiedAt: "now" } }),
    };
    const message = getValidationSyncMessage(result);
    expect(message).toContain("Protected-sourcebeleid gecontroleerd");
    expect(message).toContain("head-b");
    expect(message).toContain("geen Actions-pass");
    expect(message).not.toContain("Gitea Actions-run");
  });

  it("does not treat a stored source receipt as a fresh review attestation", () => {
    const result = {
      validationPolicy: { validationMode: "protected_source" as const },
      branch: "feature/change", headSha: "head-b",
      delivery: delivery("head-a", { sourceReviewEvidence: { provider: "protected_source", repositoryId: 8, policySha256: "old-policy", branch: "feature/change", defaultBranch: "main", baseSha: "base", pullRequestNumber: 12, headSha: "head-a", mergeCommitSha: "merge-a", mergedAt: "2026-10-18T10:00:00Z", verifiedAt: "2026-10-18T10:01:00Z" } }),
    };
    const message = getValidationSyncMessage(result);
    expect(message).toContain("geen Actions-pass");
    expect(message).toContain("verse PR-reviewattestatie geleverd");
    expect(message).not.toContain("review en mergebeleid bevestigd");
  });

  it("requires a returned successful run bound to the delivery head and recorded evidence", () => {
    const run = { id: 9, run_number: 9, html_url: "https://example.test/run/9", path: ".gitea/workflows/ci.yml", head_branch: "feature/change", head_sha: "head-b", status: "completed", conclusion: "success" };
    const stale = delivery("head-a", { validationEvidence: { provider: "gitea_actions", runId: 8, runNumber: 8, url: "https://example.test/run/8", workflowPath: run.path, headSha: "head-a", conclusion: "success", verifiedAt: "now" } });
    expect(getValidationSyncMessage({ validationPolicy: { validationMode: "ci_v1" }, delivery: stale, run })).toContain("geen actuele Gitea Actions-pass");
    const current = delivery("head-b", { validationEvidence: { provider: "gitea_actions", runId: 9, runNumber: 9, url: run.html_url, workflowPath: run.path, headSha: "head-b", conclusion: "success", verifiedAt: "now" } });
    expect(getValidationSyncMessage({ validationPolicy: { validationMode: "ci_v1" }, delivery: current, run })).toContain("succesvol bevestigd voor exacte head head-b");
    expect(getValidationSyncMessage({ validationPolicy: { validationMode: "ci_v1" }, delivery: current })).toContain("geen actuele Gitea Actions-pass");
  });
});
