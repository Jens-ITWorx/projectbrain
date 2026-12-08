import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoSnapshotCommands } from "./projectRepoSnapshotCommands";
import { createProjectRepoWorkPlanCommands } from "./projectRepoWorkPlanCommands";

const buildDeliveryProject = () => {
  const base = structuredClone(mockProjects[0]!);
  const update = vi.fn<(project: Project) => void>();
  createProjectRepoDesignCommands({ findProject: () => base, updateProject: update, now: () => "2026-07-29T23:00:00.000Z" }).generateRepoBlueprint(base.id);
  const designed = update.mock.calls.at(-1)![0];
  createProjectRepoDeliveryCommands({ findProject: () => designed, updateProject: update, now: () => "2026-07-29T23:10:00.000Z" }).generateRepoDeliveryPackage(base.id, { blueprintId: `repo-blueprint-${base.id}` });
  return { project: update.mock.calls.at(-1)![0], update };
};

describe("project repo work-plan and snapshot commands", () => {
  it("creates a sequenced work plan from bounded delivery packages", () => {
    const { project, update } = buildDeliveryProject();
    update.mockClear();
    const plan = createProjectRepoWorkPlanCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-29T23:20:00.000Z" }).generateRepoWorkPlan(project.id)!;

    expect(plan.sourceDeliveryPackageIds).toHaveLength(1);
    expect(plan.roadmapItems[0]).toMatchObject({ phase: "foundation", linkedDeliveryPackageId: plan.sourceDeliveryPackageIds[0] });
    expect(plan.roadmapItems[0]?.filePaths).toContain("README.md");
    expect(plan.validationStrategy).toContain("pnpm run audit:skills");
  });

  it("keeps an empty-source work plan explicitly blocked and non-executable", () => {
    const project = { ...structuredClone(mockProjects[0]!), repoDeliveryPackages: [], repoExpansionBriefs: [] };
    const update = vi.fn<(project: Project) => void>();
    const plan = createProjectRepoWorkPlanCommands({ findProject: () => project, updateProject: update }).generateRepoWorkPlan(project.id)!;

    expect(plan.status).toBe("draft");
    expect(plan.sourceDeliveryPackageIds).toEqual([]);
    expect(plan.roadmapItems).toHaveLength(1);
    expect(plan.roadmapItems[0]).toMatchObject({ status: "blocked", phase: "foundation" });
    expect(plan.recommendedNextPackageId).toBeUndefined();
  });

  it("generates and refreshes a traceable repo-state snapshot", () => {
    const { project: deliveryProject, update } = buildDeliveryProject();
    const plan = createProjectRepoWorkPlanCommands({ findProject: () => deliveryProject, updateProject: update, now: () => "2026-07-29T23:20:00.000Z" }).generateRepoWorkPlan(deliveryProject.id)!;
    const planned = update.mock.calls.at(-1)![0];
    const first = createProjectRepoSnapshotCommands({ findProject: () => planned, updateProject: update, now: () => "2026-07-29T23:30:00.000Z" }).generateRepoStateSnapshot(planned.id)!;

    expect(first.plannedFiles).toContain("README.md");
    expect(first.linkedWorkPlanIds).toContain(plan.id);
    expect(first.inventorySource).toBe("projectbrain-derived");
    const persisted = update.mock.calls.at(-1)![0];
    const refreshed = createProjectRepoSnapshotCommands({ findProject: () => persisted, updateProject: update, now: () => "2026-07-30T00:00:00.000Z" }).generateRepoStateSnapshot(persisted.id)!;
    expect(refreshed.createdAt).toBe(first.createdAt);
    expect(refreshed.updatedAt).toBe("2026-07-30T00:00:00.000Z");
  });

  it("makes missing repo prerequisites visible as blocking snapshot gaps", () => {
    const project = { ...structuredClone(mockProjects[0]!), repoBlueprints: [], repoExpansionBriefs: [], repoDeliveryPackages: [], repoWorkPlans: [], repositoryIntakes: [] };
    const update = vi.fn<(project: Project) => void>();
    const snapshot = createProjectRepoSnapshotCommands({ findProject: () => project, updateProject: update }).generateRepoStateSnapshot(project.id)!;
    expect(snapshot.gaps.filter((gap) => gap.severity === "blocking").map((gap) => gap.area)).toEqual(expect.arrayContaining(["foundation", "handoff"]));
    expect(snapshot.summary).toContain("not live disk truth");
  });
});
