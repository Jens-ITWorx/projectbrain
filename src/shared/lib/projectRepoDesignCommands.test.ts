import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

describe("project repo design commands", () => {
  it("generates a deterministic blueprint and refreshes it in place", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const first = createProjectRepoDesignCommands({ findProject: () => project, updateProject, now: () => "2026-07-29T23:00:00.000Z" });

    const blueprint = first.generateRepoBlueprint(project.id)!;
    expect(blueprint.id).toBe(`repo-blueprint-${project.id}`);
    expect(blueprint.artifacts.some((artifact) => artifact.path === "AGENTS.md")).toBe(true);
    expect(blueprint.implementationSlices).toHaveLength(3);
    const persisted = updateProject.mock.calls[0]![0];

    const refreshed = createProjectRepoDesignCommands({ findProject: () => persisted, updateProject, now: () => "2026-07-30T00:00:00.000Z" }).generateRepoBlueprint(project.id)!;
    expect(refreshed.generatedAt).toBe(blueprint.generatedAt);
    expect(refreshed.updatedAt).toBe("2026-07-30T00:00:00.000Z");
    expect(updateProject.mock.calls.at(-1)![0].repoBlueprints?.filter((item) => item.id === blueprint.id)).toHaveLength(1);
  });

  it("builds an expansion brief with explicit files, validation and traceability", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectRepoDesignCommands({ findProject: () => project, updateProject, now: () => "2026-07-29T23:00:00.000Z" });

    const brief = commands.generateRepoExpansionBrief(project.id, {
      expansionType: "feature-expansion",
      targetArea: "Audit Evidence",
      sourceEntityIds: ["source-proof"],
      suggestedFiles: ["src/features/audit/index.ts"],
    });

    expect(brief?.id).toBe(`repo-expansion-${project.id}-audit-evidence`);
    expect(brief?.repositoryChanges.map((change) => change.path)).toEqual(expect.arrayContaining([
      "docs/design/audit-evidence-implementation-map.md",
      "src/features/audit-evidence/README.md",
      "src/features/audit/index.ts",
    ]));
    expect(brief?.validationCommands).toContain("pnpm run audit:all");
    expect(brief?.sourceEntityIds).toContain("source-proof");
  });

  it("does not generate design artifacts for an unknown project", () => {
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectRepoDesignCommands({ findProject: () => undefined, updateProject });
    expect(commands.generateRepoBlueprint("missing")).toBeUndefined();
    expect(commands.generateRepoExpansionBrief("missing", { expansionType: "feature-expansion", targetArea: "none" })).toBeUndefined();
    expect(updateProject).not.toHaveBeenCalled();
  });

  it("does not return an artifact when the persistence boundary rejects the update", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => boolean>(() => false);
    const commands = createProjectRepoDesignCommands({ findProject: () => project, updateProject });

    expect(commands.generateRepoBlueprint(project.id)).toBeUndefined();
    expect(updateProject).toHaveBeenCalledOnce();
  });
});
