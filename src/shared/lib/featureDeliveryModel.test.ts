import { describe, expect, it } from "vitest";
import { getCurrentValidationResults, hasCurrentSourceReviewEvidence, hasExactHeadValidationEvidence, type FeatureDeliverySpec } from "./featureDeliveryModel";

const spec = (overrides: Partial<FeatureDeliverySpec> = {}): FeatureDeliverySpec => ({
  version: 1, problem: "problem", desiredOutcome: "outcome", users: [], goals: [], nonGoals: [], acceptanceCriteria: [], implementationPlan: [], risks: [], validationCommands: [], status: "validating", changedFiles: [], progressNotes: [], validationResults: [], updatedBy: "test", updatedAt: "now", ...overrides,
});

describe("feature delivery validation display semantics", () => {
  it("uses only explicitly current-head results for current counts", () => {
    const delivery = spec({ headSha: "head-b", validationResults: [
      { command: "test", status: "passed", headSha: "head-a", scope: "historical" },
      { command: "test", status: "failed", headSha: "head-b", scope: "current" },
    ], currentValidationResults: [{ command: "test", status: "failed", headSha: "head-b", scope: "current" }] });
    expect(getCurrentValidationResults(delivery)?.map((result) => result.status)).toEqual(["failed"]);
  });

  it("rejects a mixed or missing head instead of showing a stale green count", () => {
    const oldHead = { command: "test", status: "passed" as const, headSha: "head-a", scope: "current" as const };
    expect(getCurrentValidationResults(spec({ headSha: "head-b", currentValidationResults: [oldHead] }))).toBeUndefined();
    expect(getCurrentValidationResults(spec({ currentValidationResults: [{ command: "test", status: "passed" }] }))).toBeUndefined();
    expect(getCurrentValidationResults(spec({ headSha: "head-b", currentValidationResults: [oldHead, { ...oldHead, status: "failed", headSha: "head-b" }] }))?.map((result) => result.status)).toEqual(["failed"]);
  });

  it("keeps current counts unknown for older API payloads without current results", () => {
    expect(getCurrentValidationResults(spec({ validationResults: [{ command: "old", status: "passed" }] }))).toBeUndefined();
  });

  it("claims exact-head evidence only when both heads match", () => {
    const evidence = { provider: "gitea_actions" as const, runId: 1, runNumber: 1, url: "https://example.test/run", workflowPath: ".gitea/workflows/ci.yml", headSha: "head-a", conclusion: "success" as const, verifiedAt: "now" };
    expect(hasExactHeadValidationEvidence(spec({ headSha: "head-a", validationEvidence: evidence }))).toBe(true);
    expect(hasExactHeadValidationEvidence(spec({ headSha: "head-b", validationEvidence: evidence }))).toBe(false);
    expect(hasExactHeadValidationEvidence(spec({ validationEvidence: evidence }))).toBe(false);
  });

  it("shows protected-source review separately only when the receipt binds to the current merged PR", () => {
    const mergedAt = "2026-10-19T10:00:00.000Z";
    const sourceReviewEvidence = { provider: "protected_source" as const, repositoryId: 8, policySha256: "policy-hash", branch: "projectbrain/change", defaultBranch: "main", baseSha: "base", pullRequestNumber: 12, headSha: "head-b", mergeCommitSha: "merge-b", mergedAt, verifiedAt: "2026-10-19T10:01:00.000Z" };
    const delivery = spec({ headSha: "head-b", branch: "projectbrain/change", baseBranch: "main", sourceReviewEvidence, pullRequest: { number: 12, url: "https://example.test/pr/12", title: "Change", state: "merged", mergeCommitSha: "merge-b", mergedAt } });
    expect(hasCurrentSourceReviewEvidence(delivery)).toBe(true);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, headSha: undefined }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, pullRequest: { ...delivery.pullRequest!, number: 13 } }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, pullRequest: { ...delivery.pullRequest!, mergeCommitSha: "other-merge" } }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, pullRequest: { ...delivery.pullRequest!, mergedAt: "2026-10-19T10:02:00.000Z" } }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, branch: "other-branch" }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, baseBranch: "release" }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, branch: undefined }))).toBe(false);
    expect(hasCurrentSourceReviewEvidence(spec({ ...delivery, baseBranch: undefined }))).toBe(false);
  });
});
