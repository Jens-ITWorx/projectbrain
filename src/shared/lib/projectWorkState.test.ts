import { describe, expect, it } from "vitest";
import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { WorkGraphSnapshot } from "@/shared/api/operatingSystemTypes";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { resolveProjectWorkState, selectCurrentDelivery, selectRecentResult } from "./projectWorkState";

const delivery = (id: string, status: FeatureDelivery["spec"]["status"], updatedAt: string, approvalState = "approved"): FeatureDelivery => ({
  id,
  projectId: "demo",
  title: id,
  intent: `Intent ${id}`,
  priority: "normal",
  approvalState,
  createdAt: updatedAt,
  updatedAt,
  spec: {
    version: 1,
    problem: "problem",
    desiredOutcome: "outcome",
    users: [],
    goals: [],
    nonGoals: [],
    acceptanceCriteria: [],
    implementationPlan: [],
    risks: [],
    validationCommands: [],
    status,
    changedFiles: [],
    progressNotes: [],
    validationResults: [],
    updatedBy: "test",
    updatedAt,
  },
});

const auto = (patch: Partial<AutoModeState> = {}): AutoModeState => ({
  version: 1,
  profile: "normal",
  enabled: true,
  status: "running",
  autoBrainstorm: true,
  maxBrainstormIterations: 5,
  maxConsecutiveFailures: 3,
  leaseMinutes: 30,
  maxWorkItemsPerRun: 5,
  maxRunMinutes: 30,
  maxRecoveryMinutes: 120,
  pauseAfterCurrent: false,
  runs: [],
  events: [],
  updatedAt: "2026-09-06T00:00:00.000Z",
  updatedBy: "test",
  ...patch,
});

const graphWithReady = (title: string): WorkGraphSnapshot => ({
  generatedAt: "2026-09-12T12:00:00.000Z",
  nodes: [],
  ready: [{ id: "graph-1", projectId: "demo", stableKey: "finding:1", source: "finding", sourceId: "1", type: "remediation", title, canonicalLifecycle: "ready", domainLifecycle: "planned", scope: "required", priority: 90, risk: "high", blockingStatus: "open", executionEligibility: "ready", attemptCount: 0, consecutiveFailureCount: 0, dependencies: [], dependents: [], completionEvidence: [], createdAt: "2026-09-12T12:00:00.000Z", updatedAt: "2026-09-12T12:00:00.000Z" }],
  blockers: [], parallelGroups: [["graph-1"]], counts: { total: 1, ready: 1, running: 0, waiting: 0, needsUser: 0, blocked: 0, done: 0, future: 0 },
});

describe("canonical project work state", () => {
  it("uses durable ready work instead of claiming that nothing can run", () => {
    const state = resolveProjectWorkState("demo", [], auto({ enabled: false, status: "off" }), { workGraph: graphWithReady("Protect the default branch") });
    expect(state).toMatchObject({ kind: "queued", label: "Gepauzeerd", diagnosis: { kind: "policy_boundary" }, primaryRoute: "/projects/demo/auto" });
    expect(state.detail).toContain("Protect the default branch");
  });

  it("lets durable graph-ready work overrule a stale roadmap-only queue", () => {
    const state = resolveProjectWorkState("demo", [], auto({
      enabled: false,
      status: "off",
      roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-06T00:00:00.000Z", phases: [{ id: "p", title: "Phase", objective: "Do", status: "active", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "roadmap-item", title: "Old roadmap work", status: "pending", attempts: 0 }] }] },
    }), { workGraph: graphWithReady("Cross-domain repair") });

    expect(state.currentItem?.title).toBe("Old roadmap work");
    expect(state.detail).toContain("Cross-domain repair");
    expect(state.label).toBe("Gepauzeerd");
  });

  it("does not let Future ideas prevent a completed project from reaching Definition of Done", () => {
    const graph: WorkGraphSnapshot = {
      ...graphWithReady("future idea"),
      ready: [],
      blockers: [{ ...graphWithReady("future idea").ready[0], scope: "future", executionEligibility: "blocked", blockReason: "Outside Required + Committed scope until explicitly promoted.", blockedBy: [] }],
      counts: { total: 2, ready: 0, running: 0, waiting: 0, needsUser: 0, blocked: 1, done: 1, future: 1 },
    };
    expect(resolveProjectWorkState("demo", [], undefined, { workGraph: graph, completionStatus: "complete" })).toMatchObject({ lifecycle: "done", diagnosis: { kind: "roadmap_complete" } });
  });

  it("keeps paused work visible and routes to the queue controls", () => {
    const state = auto({ enabled: false, status: "off", roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-06T00:00:00Z", phases: [{ id: "p", title: "Phase", objective: "Do", status: "active", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "i", title: "Saved instruction", status: "pending", attempts: 0 }] }] } });
    expect(resolveProjectWorkState("demo", [], state)).toMatchObject({ kind: "queued", label: "Gepauzeerd", lifecycle: "ready", diagnosis: { kind: "policy_boundary" }, primaryRoute: "/projects/demo/auto" });
  });

  it("does not let an old failure hide an open PR or send the user back to the same workspace", () => {
    const state = resolveProjectWorkState("demo", [delivery("old-failure", "failed", "2026-09-01T00:00:00Z"), delivery("current-pr", "pull_request_open", "2026-09-06T00:00:00Z")]);
    expect(state.currentDelivery?.id).toBe("current-pr");
    expect(state.primaryRoute).toBe("/projects/demo/initiatives/current-pr");
  });

  it("does not promise automatic recovery while Auto is disabled", () => {
    const state = resolveProjectWorkState("demo", [], auto({ enabled: false, status: "off", blocker: { kind: "retryable", reason: "Runner timeout", at: "2026-09-06T00:00:00Z" } }));
    expect(state.autoRetrying).toBe(false);
    expect(state.kind).not.toBe("retrying");
  });
  it("selects the current delivery by user-impact priority rather than array order", () => {
    const current = selectCurrentDelivery([
      delivery("draft", "draft", "2026-09-06T00:03:00.000Z"),
      delivery("executing", "executing", "2026-09-06T00:02:00.000Z"),
      delivery("decision", "awaiting_approval", "2026-09-06T00:01:00.000Z", "pending"),
    ]);
    expect(current?.id).toBe("decision");
  });

  it("selects the newest verified/released result independently from active work", () => {
    expect(selectRecentResult([
      delivery("old", "verified", "2026-09-05T10:00:00.000Z"),
      delivery("new", "released", "2026-09-05T12:00:00.000Z"),
      delivery("active", "executing", "2026-09-05T13:00:00.000Z"),
    ])?.id).toBe("new");
  });

  it("routes an Auto human blocker into Jouw aandacht", () => {
    const state = resolveProjectWorkState("demo", [], auto({ status: "blocked", blocker: { at: "2026-09-06T00:00:00.000Z", reason: "Owner decision required", kind: "human" } }));
    expect(state).toMatchObject({ kind: "needs_user", lifecycle: "needs_user", diagnosis: { kind: "human_decision" }, primaryRoute: "/projects/demo/attention", autoHumanBlocker: true });
  });

  it("keeps technical Auto blockers in automatic recovery", () => {
    const state = resolveProjectWorkState("demo", [], auto({ status: "blocked", blocker: { at: "2026-09-06T00:00:00.000Z", retryAt: "2026-09-06T00:30:00.000Z", reason: "Runner timeout", kind: "retryable" } }));
    expect(state).toMatchObject({ kind: "retrying", lifecycle: "recovering", diagnosis: { kind: "retry_cooldown" }, primaryRoute: "/projects/demo/overview", autoRetrying: true });
  });

  it("distinguishes active leases from queued autonomous work", () => {
    const queued = resolveProjectWorkState("demo", [], auto({
      roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-06T00:00:00.000Z", phases: [{ id: "p", title: "Phase", objective: "Do", status: "active", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "i", title: "Task", status: "pending", attempts: 0 }] }] },
    }));
    expect(queued.kind).toBe("queued");

    const working = resolveProjectWorkState("demo", [], auto({
      roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-06T00:00:00.000Z", phases: [{ id: "p", title: "Phase", objective: "Do", status: "executing", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "i", title: "Task", status: "in_progress", attempts: 1 }] }] },
      activeLease: { token: "t", kind: "implement", actor: "chatgpt", roadmapId: "r", phaseId: "p", itemId: "i", createdAt: new Date(Date.now() - 60_000).toISOString(), expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() },
    }));
    expect(working.kind).toBe("working");
  });

  it("keeps Future and Stretch suggestions out of the active project workload", () => {
    const state = resolveProjectWorkState("demo", [], auto({
      roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: new Date().toISOString(), phases: [{ id: "p", title: "Ideas", objective: "Later", status: "active", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [
        { id: "future", title: "Future idea", status: "pending", attempts: 0, scope: "future" },
        { id: "stretch", title: "Stretch idea", status: "pending", attempts: 0, scope: "stretch" },
      ] }] },
    }));
    expect(state).toMatchObject({ autoOpenItems: 0, totalCommittedWorkCount: 0, lifecycle: "ready" });
  });

  it("does not present an expired lease as active work", () => {
    const state = resolveProjectWorkState("demo", [], auto({
      roadmap: { id: "r", title: "Roadmap", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: new Date().toISOString(), phases: [{ id: "p", title: "Phase", objective: "Do", status: "executing", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "i", title: "Task", status: "in_progress", attempts: 1 }] }] },
      activeLease: { token: "t", kind: "implement", actor: "chatgpt", roadmapId: "r", phaseId: "p", itemId: "i", createdAt: new Date(Date.now() - 120_000).toISOString(), expiresAt: new Date(Date.now() - 60_000).toISOString() },
    }));
    expect(state.autoWorking).toBe(false);
    expect(state.kind).toBe("queued");
  });

  it("calls work blocked only when no recovery or execution is going on", () => {
    const failed = [delivery("stuk", "failed", "2026-09-06T00:00:00.000Z")];
    expect(resolveProjectWorkState("demo", failed, auto()).kind).toBe("blocked");
    expect(resolveProjectWorkState("demo", failed, auto({ status: "blocked", blocker: { at: "2026-09-06T00:00:00.000Z", reason: "Test faalde", kind: "retryable" } })).lifecycle).toBe("recovering");
  });

  it("lets a live lease outrank a plan that only waits for a merge", () => {
    const lease = { token: "t", kind: "implement" as const, actor: "chatgpt", roadmapId: "r", phaseId: "p", createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString() };
    const waiting = [delivery("pr", "pull_request_open", "2026-09-06T00:00:00.000Z")];
    expect(resolveProjectWorkState("demo", waiting, auto()).lifecycle).toBe("waiting");
    expect(resolveProjectWorkState("demo", waiting, auto({ activeLease: lease })).lifecycle).toBe("running");
  });
});
