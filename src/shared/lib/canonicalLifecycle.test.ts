import { describe, expect, it } from "vitest";
import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { canonicalLifecycleForAutonomy, canonicalLifecycleForDelivery } from "./canonicalLifecycle";

const delivery = (status: FeatureDelivery["spec"]["status"], approvalState = "approved"): FeatureDelivery => ({
  id: status,
  projectId: "demo",
  title: status,
  intent: status,
  priority: "normal",
  approvalState,
  createdAt: "2026-09-01T00:00:00.000Z",
  updatedAt: "2026-09-01T00:00:00.000Z",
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
    updatedAt: "2026-09-01T00:00:00.000Z",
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
  updatedAt: "2026-09-01T00:00:00.000Z",
  updatedBy: "test",
  ...patch,
});

describe("canonical seven-state lifecycle", () => {
  it("maps delivery facts without exposing technical statuses as product states", () => {
    expect(canonicalLifecycleForDelivery(delivery("draft"))).toBe("ready");
    expect(canonicalLifecycleForDelivery(delivery("awaiting_approval", "pending"))).toBe("needs_user");
    expect(canonicalLifecycleForDelivery(delivery("executing"))).toBe("running");
    expect(canonicalLifecycleForDelivery(delivery("pull_request_open"))).toBe("waiting");
    expect(canonicalLifecycleForDelivery(delivery("failed"))).toBe("failed");
    expect(canonicalLifecycleForDelivery(delivery("released"))).toBe("done");
  });

  it("keeps recovery technical and makes expired leases ready to claim again", () => {
    expect(canonicalLifecycleForAutonomy(auto({
      status: "blocked",
      blocker: { kind: "retryable", reason: "Runner timeout", at: "2026-09-01T00:00:00Z" },
    }))).toBe("recovering");
    expect(canonicalLifecycleForAutonomy(auto({
      activeLease: { token: "t", kind: "implement", actor: "test", roadmapId: "r", phaseId: "p", createdAt: "2026-09-01T00:00:00Z", expiresAt: "2026-09-01T00:10:00Z" },
    }), Date.parse("2026-09-01T00:05:00Z"))).toBe("running");
    expect(canonicalLifecycleForAutonomy(auto({
      activeLease: { token: "t", kind: "implement", actor: "test", roadmapId: "r", phaseId: "p", createdAt: "2026-09-01T00:00:00Z", expiresAt: "2026-09-01T00:10:00Z" },
    }), Date.parse("2026-09-01T00:11:00Z"))).toBe("ready");
  });

  it("does not treat Future-only backlog as active autonomous work", () => {
    expect(canonicalLifecycleForAutonomy(auto({
      roadmap: { id: "r", title: "Ideas", sourceMarkdown: "", status: "active", currentPhaseIndex: 0, importedAt: "2026-09-01T00:00:00Z", phases: [{ id: "p", title: "Later", objective: "Later", status: "active", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0, items: [{ id: "future", title: "Later", status: "pending", attempts: 0, scope: "future" }] }] },
    }))).toBe("ready");
  });
});
