import { describe, expect, it } from "vitest";
import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { resolveProjectResume } from "./projectResume";

const delivery = (status: FeatureDelivery["spec"]["status"]): FeatureDelivery => ({
  id: status,
  projectId: "demo",
  title: status,
  intent: status,
  priority: "normal",
  approvalState: "approved",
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

const activeAuto: AutoModeState = {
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
  activeLease: { token: "t", kind: "implement", actor: "test", roadmapId: "r", phaseId: "p", createdAt: "2026-09-01T00:00:00Z", expiresAt: "2999-01-01T00:00:00Z" },
  runs: [],
  events: [],
  updatedAt: "2026-09-01T00:00:00.000Z",
  updatedBy: "test",
};

describe("canonical project resume routing", () => {
  it("prioritizes human attention over active autonomous work", () => {
    const decision = resolveProjectResume({ projectId: "demo", autoState: activeAuto, attentionRequired: true });
    expect(decision).toMatchObject({ destination: "attention", route: "/projects/demo/attention", lifecycle: "needs_user" });
  });

  it("routes active work to the current-state surface", () => {
    const decision = resolveProjectResume({ projectId: "demo", autoState: activeAuto });
    expect(decision).toMatchObject({ destination: "now", route: "/projects/demo/overview", lifecycle: "running" });
  });

  it("routes a verified result to Results and an idle project to Overview", () => {
    expect(resolveProjectResume({ projectId: "demo", deliveries: [delivery("released")] })).toMatchObject({
      destination: "result",
      route: "/projects/demo/results",
      lifecycle: "done",
    });
    expect(resolveProjectResume({ projectId: "demo" })).toMatchObject({
      destination: "overview",
      route: "/projects/demo/overview",
      lifecycle: "ready",
    });
  });
});
