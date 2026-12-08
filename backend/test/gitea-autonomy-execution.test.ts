import { describe, expect, it } from "vitest";
import { hasGiteaAutonomyCompletionEvidence } from "../src/repositories/autonomyRepository.js";
import { autonomyGiteaBranch, isGiteaAutoExecutionBranch } from "../src/services/giteaAutonomyExecution.js";

describe("Gitea Auto execution contract", () => {
  it("derives one deterministic atomic-claim branch from a durable work id", () => {
    expect(autonomyGiteaBranch("PHX-003")).toBe("projectbrain/auto/phx-003");
    expect(autonomyGiteaBranch("  UI / Polish #4  ")).toBe("projectbrain/auto/ui-polish-4");
    expect(isGiteaAutoExecutionBranch("projectbrain/auto/phx-003")).toBe(true);
    expect(isGiteaAutoExecutionBranch("chatgpt/other-work")).toBe(false);
  });

  it("keeps long identifiers within Gitea's branch limit without collapsing normalized IDs", () => {
    const prefix = "work-item-".repeat(14);
    const first = `${prefix}alpha`;
    const second = `${prefix}beta`;
    const composed = "é".repeat(120);
    const decomposed = "e\u0301".repeat(120);
    const branches = [first, second, composed, decomposed].map(autonomyGiteaBranch);

    expect(branches.every((branch) => branch.length <= 100)).toBe(true);
    expect(new Set(branches).size).toBe(branches.length);
    expect(autonomyGiteaBranch(first)).toBe(autonomyGiteaBranch(first));
    expect(autonomyGiteaBranch("safe/short-id")).toBe("projectbrain/auto/safe-short-id");
    expect(autonomyGiteaBranch("x".repeat(82))).toBe(`${"projectbrain/auto/"}${"x".repeat(82)}`);
    expect(autonomyGiteaBranch("x".repeat(82))).toHaveLength(100);
  });

  it("requires merge, exact head and validation evidence before Gitea completion is authoritative", () => {
    expect(hasGiteaAutonomyCompletionEvidence([
      "gitea:auto:merge:abc",
      "gitea:auto:head:def",
    ])).toBe(false);
    expect(hasGiteaAutonomyCompletionEvidence([
      "gitea:auto:merge:abc",
      "gitea:auto:head:def",
      "gitea:auto:validation:42",
    ])).toBe(true);
  });
});
