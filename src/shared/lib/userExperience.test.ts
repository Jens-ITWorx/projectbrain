import { describe, expect, it } from "vitest";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { getCapabilityPresentation, getDeliveryUserPresentation } from "@/shared/lib/userExperience";

const delivery = (status: FeatureDelivery["spec"]["status"], approvalState = "approved"): FeatureDelivery => ({
  id: "delivery-1",
  projectId: "project-1",
  title: "Onboarding vereenvoudigen",
  intent: "Maak de onboarding begrijpelijker.",
  priority: "normal",
  approvalState,
  createdAt: "2026-08-31T00:00:00.000Z",
  updatedAt: "2026-08-31T00:00:00.000Z",
  spec: {
    version: 1,
    problem: "De onboarding is te technisch.",
    desiredOutcome: "Een eenvoudige gebruikersflow.",
    users: ["nieuwe gebruiker"],
    goals: ["verminder cognitieve belasting"],
    nonGoals: [],
    acceptanceCriteria: ["één duidelijke primaire flow"],
    implementationPlan: ["vereenvoudig de hoofdflow"],
    risks: [],
    validationCommands: ["pnpm test"],
    status,
    changedFiles: [],
    progressNotes: [],
    validationResults: [],
    updatedBy: "test",
    updatedAt: "2026-08-31T00:00:00.000Z",
  },
});

describe("getDeliveryUserPresentation", () => {
  it("presents autonomous execution as work that needs no user action", () => {
    const result = getDeliveryUserPresentation(delivery("executing"));
    expect(result.state).toBe("working");
    expect(result.userActionRequired).toBe(false);
    expect(result.label).toBe("ProjectBrain werkt");
  });

  it("only presents an explicit pending approval as a user decision", () => {
    const result = getDeliveryUserPresentation(delivery("awaiting_approval", "pending"));
    expect(result.state).toBe("needs_user");
    expect(result.userActionRequired).toBe(true);
  });

  it("presents validation and pull-request work as an external wait instead of a user approval", () => {
    expect(getDeliveryUserPresentation(delivery("validating")).state).toBe("waiting_external");
    expect(getDeliveryUserPresentation(delivery("pull_request_open")).state).toBe("waiting_external");
  });

  it("presents verified work as complete", () => {
    const result = getDeliveryUserPresentation(delivery("verified"));
    expect(result.state).toBe("ready");
    expect(result.progress).toBe(100);
  });
});

describe("getCapabilityPresentation", () => {
  it("does not equate a reachable connector with autonomous readiness", () => {
    const result = getCapabilityPresentation({
      projectDataReady: true,
      connectorReady: true,
      repositoryLinked: false,
    });
    expect(result.canAnalyze).toBe(false);
    expect(result.canDeliver).toBe(false);
  });

  it("reports delivery readiness only when project, connector, repository and validation are usable", () => {
    const result = getCapabilityPresentation({
      projectDataReady: true,
      connectorReady: true,
      repositoryLinked: true,
      repositoryWritable: true,
      validationReady: true,
    });
    expect(result.canAnalyze).toBe(true);
    expect(result.canModify).toBe(true);
    expect(result.canDeliver).toBe(true);
  });
});
