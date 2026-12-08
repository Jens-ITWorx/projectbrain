import { describe, expect, it } from "vitest";
import { hasAutonomyDeliveryCompletionEvidence, isAutonomyDeliveryAssignmentAllowed } from "../src/repositories/autonomyCompletionEvidence.js";

const delivery = () => ({
  status: "merged",
  headSha: "a".repeat(40),
  branch: "projectbrain/change",
  baseBranch: "main",
  pullRequest: { number: 12, mergeCommitSha: "c".repeat(40), mergedAt: "2026-10-19T12:00:00.000Z" },
});

describe("Auto Mode delivery completion evidence", () => {
  it("does not treat terminal status and a merge commit alone as completion proof", () => {
    expect(hasAutonomyDeliveryCompletionEvidence(delivery())).toBe(false);
  });

  it("accepts a current-head successful Actions receipt for a merged delivery", () => {
    expect(hasAutonomyDeliveryCompletionEvidence({
      ...delivery(),
      validationEvidence: { provider: "gitea_actions", conclusion: "success", headSha: "a".repeat(40) },
    })).toBe(true);
  });

  it("accepts only a protected-source receipt bound to the exact repository, policy, PR, head and merge", () => {
    const evidence = {
      provider: "protected_source",
      repositoryId: 42,
      policySha256: "b".repeat(64),
      branch: "projectbrain/change",
      defaultBranch: "main",
      baseSha: "d".repeat(40),
      pullRequestNumber: 12,
      headSha: "a".repeat(40),
      mergeCommitSha: "c".repeat(40),
      mergedAt: "2026-10-19T12:00:00.000Z",
      verifiedAt: "2026-10-19T12:00:01.000Z",
    };
    expect(hasAutonomyDeliveryCompletionEvidence({ ...delivery(), sourceReviewEvidence: evidence })).toBe(true);
    expect(hasAutonomyDeliveryCompletionEvidence({ ...delivery(), sourceReviewEvidence: { ...evidence, headSha: "e".repeat(40) } })).toBe(false);
    expect(hasAutonomyDeliveryCompletionEvidence({ ...delivery(), sourceReviewEvidence: { ...evidence, mergeCommitSha: "f".repeat(40) } })).toBe(false);
    expect(hasAutonomyDeliveryCompletionEvidence({ ...delivery(), sourceReviewEvidence: { ...evidence, pullRequestNumber: 13 } })).toBe(false);
    expect(hasAutonomyDeliveryCompletionEvidence({ ...delivery(), sourceReviewEvidence: { ...evidence, policySha256: "not-a-policy" } })).toBe(false);
  });

  it("binds unlinked work only to its canonical repository and branch while preserving an existing explicit link", () => {
    const target = { repositoryLinkId: "canonical-link", branch: "projectbrain/auto/task-1" };
    const completion = {
      ...delivery(), branch: "projectbrain/auto/task-2", sourceReviewEvidence: {
        provider: "protected_source", repositoryId: 42, policySha256: "b".repeat(64), branch: "projectbrain/auto/task-2", defaultBranch: "main",
        baseSha: "d".repeat(40), pullRequestNumber: 12, headSha: "a".repeat(40), mergeCommitSha: "c".repeat(40),
        mergedAt: "2026-10-19T12:00:00.000Z", verifiedAt: "2026-10-19T12:00:01.000Z",
      },
    };
    const otherDelivery = { id: "other-delivery", spec: { ...completion, repositoryId: "other-link", branch: "projectbrain/auto/task-2" } };
    const canonicalDelivery = { id: "canonical-delivery", spec: { ...completion, repositoryId: "canonical-link", branch: "projectbrain/auto/task-1" } };
    expect(hasAutonomyDeliveryCompletionEvidence(completion)).toBe(true);
    expect(isAutonomyDeliveryAssignmentAllowed({ id: "task-1" }, otherDelivery, target)).toBe(false);
    expect(isAutonomyDeliveryAssignmentAllowed({ id: "task-1" }, canonicalDelivery, target)).toBe(true);
    expect(isAutonomyDeliveryAssignmentAllowed({ id: "task-1", deliveryId: "existing-delivery" }, { id: "existing-delivery", spec: { repositoryId: "legacy-link", branch: "chatgpt/existing" } }, target)).toBe(true);
  });
});
