import { describe, expect, it } from "vitest";
import { reconcileAutonomyPlan } from "../src/services/autonomyReplanner.js";
import { normalizeAutonomyState } from "../src/repositories/autonomyRepository.js";

const state = () => normalizeAutonomyState({ enabled: true, roadmap: { id: "roadmap-1", title: "Release", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-12T10:00:00.000Z", phases: [{ id: "phase-1", title: "Build", objective: "Ship", status: "executing", items: [{ id: "item-1", title: "Feature", source: "delivery", deliveryId: "delivery-1", status: "in_progress", attempts: 1 }] }] } });

describe("autonomy reality reconciliation", () => {
  it("preserves work completed by an external merge", () => {
    const result = reconcileAutonomyPlan(state(), [{ itemId: "item-1", deliveryId: "delivery-1", status: "merged",
      headSha: "a".repeat(40), mergeCommitSha: "c".repeat(40), pullRequestNumber: 12, mergedAt: "2026-10-19T12:00:00.000Z",
      validationEvidence: { provider: "gitea_actions", conclusion: "success", headSha: "a".repeat(40) } }]);
    const item = result.state.roadmap?.phases[0]?.items[0];
    expect(item?.status).toBe("completed");
    expect(item?.completionEvidence).toEqual(expect.arrayContaining(["delivery:delivery-1", `gitea:auto:merge:${"c".repeat(40)}`, `gitea:auto:validation:${"a".repeat(40)}`]));
  });

  it("does not complete from a terminal delivery status without trusted completion evidence", () => {
    const result = reconcileAutonomyPlan(state(), [{ itemId: "item-1", deliveryId: "delivery-1", status: "merged", mergeCommitSha: "a".repeat(40) }]);
    const item = result.state.roadmap?.phases[0]?.items[0];
    expect(item?.status).not.toBe("completed");
    expect(item?.waitingExternal).toBe(true);
    expect(item?.completionEvidence).toBeUndefined();
  });

  it("completes an external protected-source merge only with its exact receipt", () => {
    const sourceReviewEvidence = {
      provider: "protected_source" as const, repositoryId: 42, policySha256: "b".repeat(64),
      branch: "projectbrain/change", defaultBranch: "main", baseSha: "d".repeat(40), pullRequestNumber: 12,
      headSha: "a".repeat(40), mergeCommitSha: "c".repeat(40), mergedAt: "2026-10-19T12:00:00.000Z",
      verifiedAt: "2026-10-19T12:00:01.000Z",
    };
    const signal = { itemId: "item-1", deliveryId: "delivery-1", status: "merged", headSha: "a".repeat(40),
      branch: sourceReviewEvidence.branch, baseBranch: sourceReviewEvidence.defaultBranch,
      mergeCommitSha: "c".repeat(40), pullRequestNumber: 12, mergedAt: sourceReviewEvidence.mergedAt, sourceReviewEvidence };
    const result = reconcileAutonomyPlan(state(), [signal]);
    expect(result.state.roadmap?.phases[0]?.items[0]).toMatchObject({ status: "completed" });
    expect(result.state.roadmap?.phases[0]?.items[0]?.completionEvidence).toContain(`gitea:auto:validation:${sourceReviewEvidence.policySha256}`);

    const mismatched = reconcileAutonomyPlan(state(), [{ ...signal, sourceReviewEvidence: { ...sourceReviewEvidence, pullRequestNumber: 13 } }]);
    expect(mismatched.state.roadmap?.phases[0]?.items[0]).toMatchObject({ status: "pending", waitingExternal: true });
  });

  it("adds bounded recovery work for superseded delivery state", () => {
    const result = reconcileAutonomyPlan(state(), [{ itemId: "item-1", deliveryId: "delivery-1", status: "superseded", supersededBy: "delivery-2" }]);
    expect(result.repairItems).toHaveLength(1);
    expect(result.state.roadmap?.phases[0]?.items).toHaveLength(2);
    expect(result.state.roadmap?.phases[0]?.items[1]?.source).toBe("recovery");
  });

  it("replans a previously completed item when its delivery is superseded", () => {
    const completed = state();
    completed.roadmap!.phases[0].items[0].status = "completed";
    const result = reconcileAutonomyPlan(completed, [{ itemId: "item-1", deliveryId: "delivery-1", status: "merged", supersededBy: "delivery-2" }]);
    expect(result.repairItems).toHaveLength(1);
    expect(result.state.roadmap?.phases[0]?.items[0]).toMatchObject({ status: "completed", supersededBy: "delivery-2" });
  });

  it("clears an external wait when the observed delivery becomes available again", () => {
    const waiting = state();
    const item = waiting.roadmap?.phases[0]?.items[0];
    if (!item) throw new Error("test item missing");
    item.waitingExternal = true;
    item.lastError = "Provider unavailable";
    const result = reconcileAutonomyPlan(waiting, [{ itemId: item.id, deliveryId: "delivery-1", status: "executing" }]);
    expect(result.changed).toBe(true);
    expect(result.state.roadmap?.phases[0]?.items[0]).toMatchObject({ waitingExternal: false, status: "in_progress" });
    expect(result.state.roadmap?.phases[0]?.items[0]?.lastError).toBeUndefined();
  });
});
