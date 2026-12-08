import { describe, expect, it } from "vitest";
import { getCurrentBuildLoopPhase, hasLinkedRepositoryEvidence } from "@/shared/lib/buildLoop";
import { getBuildLoopStepStatus } from "@/shared/lib/buildLoopWalkthrough";
import { getProjectOperatingStep } from "@/shared/lib/projectOperatingStep";
import type { Project } from "@/shared/lib/model";

const linkedRepositoryProject = (): Project => ({
  id: "projectbrain",
  name: "ProjectBrain",
  description: "Existing ProjectBrain repository",
  health: 100,
  healthStatus: "healthy",
  lastSync: "2026-08-30T18:00:00.000Z",
  domain: "development",
  status: "active",
  createdAt: "2026-08-30T18:00:00.000Z",
  updatedAt: "2026-08-30T18:00:00.000Z",
  featureGroups: [],
  memoryRules: [],
  promptTemplates: [],
  dna: {
    vision: "Operate from the linked repository.",
    goals: [],
    nonGoals: [],
    targetAudience: "Maintainers",
    principles: [],
    successMetrics: [],
    maturityStage: "Execution",
    revision: 1,
    updatedAt: "2026-08-30T18:00:00.000Z",
  },
  workspaceState: {
    projectId: "projectbrain",
    primaryObjective: "Continue the existing repository safely.",
    focusAreas: [],
    openTasksCount: 0,
    openBugCount: 0,
    activeSection: "workspace",
    updatedAt: "2026-08-30T18:00:00.000Z",
    notes: [],
  },
  repositoryLinkCount: 1,
  readyRepositoryCount: 1,
} as Project & { repositoryLinkCount: number; readyRepositoryCount: number });

describe("linked repository evidence", () => {
  it("treats a ready Gitea repository as preserved source context", () => {
    const project = linkedRepositoryProject();

    expect(hasLinkedRepositoryEvidence(project)).toBe(true);
    expect(getBuildLoopStepStatus(project, "add-sources-or-repo-intake")).toBe("done");
    expect(getCurrentBuildLoopPhase(project)).not.toBe("context");
    expect(getCurrentBuildLoopPhase(project)).not.toBe("repo-intake");
    expect(getProjectOperatingStep(project).label).not.toBe("Bronmateriaal toevoegen");
  });

  it("also recognizes synchronized Git source records as repository evidence", () => {
    const project = linkedRepositoryProject();
    delete (project as Project & { repositoryLinkCount?: number }).repositoryLinkCount;
    delete (project as Project & { readyRepositoryCount?: number }).readyRepositoryCount;
    project.sourceLibrary = [{
      id: "source-readme",
      projectId: project.id,
      title: "README.md",
      kind: "document",
      inputMode: "git",
      text: "Repository documentation",
      summary: "Repository documentation",
      status: "processed",
      suggestedDocumentationTargets: [],
      suggestedContextPackIds: [],
      extractedAssetIds: [],
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      repositoryPath: "README.md",
      repositoryBranch: "main",
      attribution: { createdBy: "imported", approvalState: "approved" },
    }];

    expect(hasLinkedRepositoryEvidence(project)).toBe(true);
    expect(getBuildLoopStepStatus(project, "add-sources-or-repo-intake")).toBe("done");
  });
});
