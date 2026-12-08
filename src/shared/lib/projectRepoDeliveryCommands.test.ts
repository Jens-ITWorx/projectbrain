import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

describe("project repo delivery commands", () => {
  it("packages an explicit blueprint manifest with validation and rollback", () => {
    const base = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    createProjectRepoDesignCommands({ findProject: () => base, updateProject, now: () => "2026-07-29T23:30:00.000Z" }).generateRepoBlueprint(base.id);
    const withBlueprint = updateProject.mock.calls[0]![0];
    updateProject.mockClear();
    const commands = createProjectRepoDeliveryCommands({ findProject: () => withBlueprint, updateProject, now: () => "2026-07-30T00:00:00.000Z" });

    const deliveryPackage = commands.generateRepoDeliveryPackage(base.id, { packageType: "foundation-handoff", blueprintId: `repo-blueprint-${base.id}` });

    expect(deliveryPackage?.fileManifest.length).toBeGreaterThan(0);
    expect(deliveryPackage?.fileManifest.some((file) => file.path === "README.md")).toBe(true);
    expect(deliveryPackage?.validationCommands).toContain("pnpm run audit:all");
    expect(deliveryPackage?.rollbackPlan.length).toBeGreaterThan(0);
    expect(updateProject.mock.calls[0]![0].starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(deliveryPackage?.id);
  });

  it("refreshes a deterministic package without duplicating it", () => {
    const base = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const input = { suggestedFiles: ["src/features/proof/index.ts"], targetArea: "Proof" };
    const first = createProjectRepoDeliveryCommands({ findProject: () => base, updateProject, now: () => "2026-07-29T23:00:00.000Z" }).generateRepoDeliveryPackage(base.id, input)!;
    const persisted = updateProject.mock.calls[0]![0];
    createProjectRepoDeliveryCommands({ findProject: () => persisted, updateProject, now: () => "2026-07-30T00:00:00.000Z" }).generateRepoDeliveryPackage(base.id, input);
    const refreshed = updateProject.mock.calls.at(-1)![0];

    expect(refreshed.repoDeliveryPackages?.filter((item) => item.id === first.id)).toHaveLength(1);
    expect(refreshed.repoDeliveryPackages?.find((item) => item.id === first.id)?.createdAt).toBe(first.createdAt);
  });

  it("refuses packages without a project or an explicit file manifest", () => {
    const project = { ...structuredClone(mockProjects[0]!), repoBlueprints: [], repoExpansionBriefs: [] };
    const updateProject = vi.fn<(project: Project) => void>();
    expect(createProjectRepoDeliveryCommands({ findProject: () => project, updateProject }).generateRepoDeliveryPackage(project.id, {})).toBeUndefined();
    expect(createProjectRepoDeliveryCommands({ findProject: () => undefined, updateProject }).generateRepoDeliveryPackage("missing", { suggestedFiles: ["README.md"] })).toBeUndefined();
    expect(updateProject).not.toHaveBeenCalled();
  });
});
