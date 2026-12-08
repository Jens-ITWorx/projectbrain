import { describe, expect, it } from "vitest";
import { mockProjects, mockReviewQueueItems } from "@/shared/lib/mock-data";
import type { Project } from "@/shared/lib/model";
import { getNextBeginnerAction } from "@/shared/lib/buildLoopWalkthrough";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";

const project = (patch: Partial<Project> = {}): Project => ({
  id: "projectbrain",
  name: "ProjectBrain",
  description: "Project operating system",
  health: 92,
  healthStatus: "healthy",
  lastSync: "2026-08-31T20:00:00.000Z",
  domain: "development",
  status: "active",
  createdAt: "2026-08-31T20:00:00.000Z",
  updatedAt: "2026-08-31T20:00:00.000Z",
  featureGroups: [],
  memoryRules: [],
  promptTemplates: [],
  initiatives: [],
  dna: {
    vision: "Make project work understandable.",
    goals: [],
    nonGoals: [],
    targetAudience: "Users",
    principles: [],
    successMetrics: [],
    maturityStage: "Execution",
    revision: 1,
    updatedAt: "2026-08-31T20:00:00.000Z",
  },
  workspaceState: {
    projectId: "projectbrain",
    primaryObjective: "Improve the product",
    focusAreas: [],
    openTasksCount: 0,
    openBugCount: 0,
    activeSection: "workspace",
    updatedAt: "2026-08-31T20:00:00.000Z",
    notes: [],
  },
  ...patch,
} as Project);

describe("user-facing project next action", () => {
  it("invites a new task when nothing needs attention", () => {
    const step = getProjectOperatingStep(project());
    expect(step.label).toBe("Nieuwe opdracht geven");
    expect(step.route).toBe("/projects/projectbrain/workspace");
    expect(step.tone).toBe("ready");
  });

  it("prioritizes a real human decision over ordinary work", () => {
    const step = getProjectOperatingStep(project({
      initiatives: [{
        id: "decision-1",
        projectId: "projectbrain",
        title: "Choose migration direction",
        intent: "Pick the irreversible migration direction.",
        status: "proposed",
        priority: "important",
        approvalState: "pending",
        featureIds: [],
        sourceType: "chatgpt_feature_delivery",
        createdAt: "2026-08-31T20:00:00.000Z",
        updatedAt: "2026-08-31T20:00:00.000Z",
      }],
    }));
    expect(step.label).toBe("Jouw aandacht bekijken");
    expect(step.route).toBe("/projects/projectbrain/attention");
  });

  it("keeps autonomous active work in the task cockpit", () => {
    const step = getProjectOperatingStep(project({
      initiatives: [{
        id: "delivery-1",
        projectId: "projectbrain",
        title: "Simplify onboarding",
        intent: "Make onboarding easier.",
        status: "active",
        priority: "normal",
        approvalState: "approved",
        featureIds: [],
        sourceType: "chatgpt_feature_delivery",
        createdAt: "2026-08-31T20:00:00.000Z",
        updatedAt: "2026-08-31T20:00:00.000Z",
      }],
    }));
    expect(step.label).toBe("Opdracht volgen");
    expect(step.route).toBe("/projects/projectbrain/workspace");
    expect(step.tone).toBe("active");
  });

  it("does not require Build Loop or release artifacts for an otherwise healthy idle project", () => {
    const value = project({
      sourceLibrary: [],
      codexHandoffs: [],
      codexSessionPacks: [],
      codexExecutionFeedback: [],
    });
    const step = getProjectOperatingStep(value);
    expect(step.label).toBe("Nieuwe opdracht geven");
    expect(step.source).toBe("project-memory");
    expect(step.validationCommands).toEqual([]);
  });

  it("keeps technical repository risk separate from human attention", () => {
    const step = getProjectOperatingStep(project({
      health: 75,
      healthStatus: "risk",
      resourceCounts: {
        repositories: 1,
        readyRepositories: 1,
        sources: 0,
        documentation: 0,
        pendingReviews: 0,
        attentionItems: 0,
        activeFindings: 1,
        criticalFindings: 1,
        warningFindings: 0,
        regressedFindings: 0,
        contextPacks: 0,
        features: 0,
        deliveryPlans: 0,
        knowledge: 0,
        enabledSkills: 0,
      },
    }));

    expect(step.label).toBe("Nieuwe opdracht geven");
    expect(step.tone).toBe("ready");
    expect(step.watchCount).toBe(0);
  });
});

const resourceCounts = (overrides: Partial<NonNullable<Project["resourceCounts"]>> = {}) => ({
  repositories: 1,
  readyRepositories: 1,
  sources: 0,
  documentation: 0,
  pendingReviews: 0,
  attentionItems: 0,
  contextPacks: 0,
  features: 0,
  deliveryPlans: 0,
  knowledge: 0,
  enabledSkills: 0,
  ...overrides,
});

const databaseProject = (overrides: Partial<Project> = {}): Project => ({
  ...structuredClone(mockProjects[0]),
  initiatives: [],
  workspaceState: {
    projectId: "widefrog",
    primaryObjective: "Ship the next safe repository slice.",
    focusAreas: [],
    openTasksCount: 0,
    openBugCount: 0,
    activeSection: "workspace",
    updatedAt: "2026-09-01T00:00:00.000Z",
    notes: [],
  },
  starterReviewItems: [],
  starterContextPacks: [],
  sourceLibrary: [],
  resourceCounts: resourceCounts(),
  ...overrides,
});

describe("database-backed project operating status", () => {
  it("does not recommend review when the live pending-review count is zero", () => {
    const value = databaseProject();

    expect(getNextBeginnerAction(value)?.id).toBe("configure-skills");
    expect(getProjectOperatingStep(value).label).not.toBe("Wachtende kennis beoordelen");
  });

  it("recommends review when the backend reports pending review work", () => {
    const value = databaseProject({ resourceCounts: resourceCounts({ pendingReviews: 2, attentionItems: 2 }) });

    expect(getNextBeginnerAction(value)?.id).toBe("review-context");
    expect(getProjectOperatingStep(value).label).toBe("Jouw aandacht bekijken");
  });

  it("does not revive stale local initiatives when the live attention count is zero", () => {
    const value = databaseProject({
      initiatives: [{
        id: "stale-decision",
        projectId: "widefrog",
        title: "Already handled",
        intent: "Historic local projection",
        status: "proposed",
        priority: "normal",
        approvalState: "pending",
        featureIds: [],
      }],
      resourceCounts: resourceCounts({ pendingReviews: 0, attentionItems: 0 }),
    });

    expect(getProjectOperatingStep(value).label).toBe("Nieuwe opdracht geven");
  });

  it("treats live counts as authoritative over stale starter review data", () => {
    const starterReview = structuredClone(mockReviewQueueItems[0]);
    const value = databaseProject({
      starterReviewItems: [{ ...starterReview, projectId: "widefrog", attribution: { ...starterReview.attribution, approvalState: "pending" } }],
      resourceCounts: resourceCounts({ pendingReviews: 0, contextPacks: 1 }),
    });

    expect(getNextBeginnerAction(value)?.id).not.toBe("review-context");
  });
});
