import { describe, expect, it } from "vitest";
import { createBlueprintPlan } from "./blueprintEngine";
import { createBrainstormSession, summarizeBrainstorm } from "./brainstormEngine";
import { selectContextPacksLocally } from "./contextPackSelector";
import { getGuidedSessionClosureState, isGuidedSessionAcceptedEvidence, isGuidedSessionClosureOpen } from "./evidenceClosure";
import { mockContextPacks, mockProjects } from "./mock-data";
import { getAuditFindingsByArea, getProjectAuditSummary, projectAuditFindings } from "./projectAudit";
import { getProjectReleaseReadiness } from "./releaseReadiness";
import { asArray, asNumber, clampPercent, normalizeProjectRuntime } from "./safeData";

const project = mockProjects[0];

describe("critical domain rules", () => {
  it("keeps the audit summary mathematically consistent", () => {
    const summary = getProjectAuditSummary();
    const grouped = getAuditFindingsByArea();
    expect(summary.total).toBe(projectAuditFindings.length);
    expect(summary.implemented + summary.queued).toBe(summary.total);
    expect(Object.values(grouped).flat()).toHaveLength(summary.total);
    expect(summary.completionPercent).toBeGreaterThanOrEqual(0);
    expect(summary.completionPercent).toBeLessThanOrEqual(100);
  });

  it("normalizes unsafe runtime values without mutating the input", () => {
    const unsafe = { ...project, name: 42, health: 180, featureGroups: undefined, memoryRules: null } as unknown as typeof project;
    const normalized = normalizeProjectRuntime(unsafe);
    expect(normalized.name).toBe("Untitled project");
    expect(normalized.health).toBe(100);
    expect(normalized.featureGroups).toEqual([]);
    expect(normalized.memoryRules).toEqual([]);
    expect(unsafe.featureGroups).toBeUndefined();
    expect(asArray(undefined)).toEqual([]);
    expect(asNumber(Number.NaN, 7)).toBe(7);
    expect(clampPercent(-2)).toBe(0);
  });

  it("treats only non-archived accepted sessions as accepted evidence", () => {
    const base = { status: "completed", closureState: undefined } as Parameters<typeof getGuidedSessionClosureState>[0];
    expect(getGuidedSessionClosureState(base)).toBe("needs-review");
    expect(isGuidedSessionClosureOpen(base)).toBe(true);
    expect(isGuidedSessionAcceptedEvidence({ ...base, closureState: "accepted" })).toBe(true);
    expect(isGuidedSessionAcceptedEvidence({ ...base, status: "archived", closureState: "accepted" })).toBe(false);
  });

  it("selects direct, approved context before unrelated or rejected context", () => {
    const candidates = mockContextPacks.filter((pack) => pack.projectId === project.id);
    const target = candidates.find((pack) => pack.featureIds?.length) ?? candidates[0];
    const response = selectContextPacksLocally(project.id, candidates, {
      mode: "codex",
      intent: `${target.title} architecture implementation`,
      targetType: target.featureIds?.length ? "feature" : "project",
      targetId: target.featureIds?.[0],
      maxPacks: 2,
    });
    expect(response.selectedContextPackIds).toHaveLength(Math.min(2, candidates.length));
    expect(response.primaryContextPackId).toBeDefined();
    expect(response.candidates[0].score).toBeGreaterThanOrEqual(response.candidates.at(-1)!.score);
    expect(response.decisionSummary).toContain("Selected");
  });

  it("blocks release readiness when the primary workspace objective is absent", () => {
    const readiness = getProjectReleaseReadiness({ ...project, workspaceState: undefined });
    expect(readiness.verdict).toBe("blocked");
    expect(readiness.blockingGates.map((gate) => gate.id)).toContain("project-memory");
    expect(readiness.score).toBeLessThan(100);
  });

  it("creates a dependency-ordered blueprint with bounded context selections", () => {
    const plan = createBlueprintPlan({ project, contextPacks: mockContextPacks, depth: "standard" });
    expect(plan.nodes.length).toBeGreaterThan(3);
    expect(plan.nodes.map((node) => node.generationOrder)).toEqual(plan.nodes.map((_, index) => index + 1));
    expect(plan.nodes.every((node) => node.contextSelection.selectedContextPackIds.length <= 3)).toBe(true);
  });

  it("generates a structured brainstorm with selected ideas and summary", () => {
    const session = createBrainstormSession(project, {
      title: "Durable database workflow",
      prompt: "Explore API, database, recovery and user-flow options for a durable core loop.",
      scope: "architecture",
      mode: "stress-test",
    });
    expect(session.ideas).toHaveLength(6);
    expect(session.selectedIdeaIds).toHaveLength(3);
    expect(session.ideas.some((idea) => idea.angle === "risk")).toBe(true);
    const summary = summarizeBrainstorm(session);
    expect(summary.selectedCount).toBe(3);
    expect(summary.ideaCount).toBe(6);
    expect(summary.averageScore).toBeGreaterThan(0);
  });
});
