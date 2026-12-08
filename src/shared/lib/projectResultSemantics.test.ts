import { describe, expect, it } from "vitest";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { isAwaitingResultVerification, isProvenProjectResult, sortNewestDeliveryFirst } from "./projectResultSemantics";

const delivery = (id: string, status: FeatureDelivery["spec"]["status"], updatedAt: string): FeatureDelivery => ({
  id,
  projectId: "demo",
  title: id,
  intent: id,
  priority: "normal",
  approvalState: "approved",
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

describe("project result truth", () => {
  it("only treats verified or released deliveries as normal user results", () => {
    expect(isProvenProjectResult(delivery("merged", "merged", "2026-09-06T00:00:00.000Z"))).toBe(false);
    expect(isProvenProjectResult(delivery("verified", "verified", "2026-09-06T00:00:00.000Z"))).toBe(true);
    expect(isProvenProjectResult(delivery("released", "released", "2026-09-06T00:00:00.000Z"))).toBe(true);
  });

  it("keeps merged work in the awaiting-verification bucket", () => {
    expect(isAwaitingResultVerification(delivery("merged", "merged", "2026-09-06T00:00:00.000Z"))).toBe(true);
    expect(isAwaitingResultVerification(delivery("verified", "verified", "2026-09-06T00:00:00.000Z"))).toBe(false);
  });

  it("orders result evidence newest first", () => {
    const rows = [
      delivery("old", "verified", "2026-09-05T10:00:00.000Z"),
      delivery("new", "released", "2026-09-05T12:00:00.000Z"),
    ].sort(sortNewestDeliveryFirst);
    expect(rows.map((row) => row.id)).toEqual(["new", "old"]);
  });
});
