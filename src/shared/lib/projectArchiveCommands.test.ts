import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectArchiveCommands } from "./projectArchiveCommands";

const timestamp = "2026-07-29T22:00:00.000Z";

const projectWithArchiveTargets = (): Project => ({
  ...structuredClone(mockProjects[0]!),
  repoExpansionBriefs: [{ id: "brief" }] as unknown as Project["repoExpansionBriefs"],
  repoBlueprints: [{ id: "blueprint" }] as unknown as Project["repoBlueprints"],
  repoDeliveryPackages: [{ id: "package" }] as unknown as Project["repoDeliveryPackages"],
  repositoryIntakes: [{ id: "intake" }] as unknown as Project["repositoryIntakes"],
  codexHandoffs: [{ id: "handoff" }] as unknown as Project["codexHandoffs"],
  codexSessionPacks: [{ id: "pack" }] as unknown as Project["codexSessionPacks"],
  handoffReviews: [{ id: "review" }] as unknown as Project["handoffReviews"],
  codexExecutionFeedback: [{ id: "feedback" }] as unknown as Project["codexExecutionFeedback"],
  repoStateSnapshots: [{ id: "snapshot" }] as unknown as Project["repoStateSnapshots"],
  repoWorkPlans: [{ id: "plan" }] as unknown as Project["repoWorkPlans"],
});

describe("project archive commands", () => {
  it("archives every supported entity with one evidence record", () => {
    const cases = [
      ["archiveRepoExpansionBrief", "repoExpansionBriefs", "brief", "status"],
      ["archiveRepoBlueprint", "repoBlueprints", "blueprint", "status"],
      ["archiveRepoDeliveryPackage", "repoDeliveryPackages", "package", "status"],
      ["archiveRepositoryIntake", "repositoryIntakes", "intake", "status"],
      ["archiveCodexHandoff", "codexHandoffs", "handoff", "archived"],
      ["archiveCodexSessionPack", "codexSessionPacks", "pack", "archived"],
      ["archiveHandoffReview", "handoffReviews", "review", "archived"],
      ["archiveCodexExecutionFeedback", "codexExecutionFeedback", "feedback", "archived"],
      ["archiveRepoStateSnapshot", "repoStateSnapshots", "snapshot", "status"],
      ["archiveRepoWorkPlan", "repoWorkPlans", "plan", "status"],
    ] as const;

    for (const [commandName, field, id, marker] of cases) {
      const project = projectWithArchiveTargets();
      const updateProject = vi.fn<(project: Project) => void>();
      const commands = createProjectArchiveCommands({ findProject: () => project, updateProject, now: () => timestamp, nonce: () => "proof" });

      expect(commands[commandName](project.id, id)).toBe(true);
      const updated = updateProject.mock.calls[0]![0];
      const entity = (updated[field] as unknown as Array<Record<string, unknown>>)[0]!;
      expect(entity[marker]).toBe(marker === "status" ? "archived" : true);
      expect(entity.updatedAt).toBe(timestamp);
      expect(updated.starterOperatingLog?.at(-1)?.linkedEntityIds).toEqual([id]);
    }
  });

  it("does not write false archive evidence for missing entities", () => {
    const project = projectWithArchiveTargets();
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectArchiveCommands({ findProject: () => project, updateProject });

    expect(commands.archiveRepoBlueprint(project.id, "missing")).toBe(false);
    expect(updateProject).not.toHaveBeenCalled();
  });
});
