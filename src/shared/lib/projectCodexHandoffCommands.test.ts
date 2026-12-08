import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectCodexHandoffCommands } from "./projectCodexHandoffCommands";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

const buildDeliveryProject = () => {
  let current = structuredClone(mockProjects[0]!);
  const update = vi.fn<(project: Project) => void>((project) => { current = project; });
  createProjectRepoDesignCommands({ findProject: () => current, updateProject: update, now: () => "2026-07-29T20:00:00.000Z" }).generateRepoBlueprint(current.id);
  createProjectRepoDeliveryCommands({ findProject: () => current, updateProject: update, now: () => "2026-07-29T20:10:00.000Z" }).generateRepoDeliveryPackage(current.id, { blueprintId: `repo-blueprint-${current.id}` });
  return { getProject: () => current, update };
};

describe("project Codex handoff commands", () => {
  it("creates a traceable handoff and session pack from a bounded delivery package", () => {
    const { getProject, update } = buildDeliveryProject();
    const project = getProject();
    const deliveryPackage = project.repoDeliveryPackages![0]!;
    const commands = createProjectCodexHandoffCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T20:20:00.000Z" });

    const handoff = commands.generateCodexHandoff(project.id, { sourceType: "delivery-package", sourceId: deliveryPackage.id })!;
    expect(handoff.linkedDeliveryPackageId).toBe(deliveryPackage.id);
    expect(handoff.allowedFiles).toEqual(deliveryPackage.fileManifest.map((file) => file.path));
    expect(handoff.validationMatrix.length).toBeGreaterThan(0);

    const sessionPack = commands.generateCodexSessionPack(project.id, handoff.id)!;
    expect(sessionPack.linkedHandoffId).toBe(handoff.id);
    expect(sessionPack.validationPlan.requiredCommands.length).toBeGreaterThan(0);
    expect(getProject().starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(handoff.id);
  });

  it("preserves creation timestamps when handoffs and session packs are refreshed", () => {
    const { getProject, update } = buildDeliveryProject();
    const deliveryPackage = getProject().repoDeliveryPackages![0]!;
    const firstCommands = createProjectCodexHandoffCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T20:20:00.000Z" });
    const firstHandoff = firstCommands.generateCodexHandoff(getProject().id, { sourceType: "delivery-package", sourceId: deliveryPackage.id })!;
    const firstPack = firstCommands.generateCodexSessionPack(getProject().id, firstHandoff.id)!;
    const refreshCommands = createProjectCodexHandoffCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T21:00:00.000Z" });

    const refreshedHandoff = refreshCommands.generateCodexHandoff(getProject().id, { sourceType: "delivery-package", sourceId: deliveryPackage.id })!;
    const refreshedPack = refreshCommands.generateCodexSessionPack(getProject().id, refreshedHandoff.id)!;
    expect(refreshedHandoff.createdAt).toBe(firstHandoff.createdAt);
    expect(refreshedHandoff.updatedAt).toBe("2026-07-29T21:00:00.000Z");
    expect(refreshedPack.createdAt).toBe(firstPack.createdAt);
    expect(refreshedPack.updatedAt).toBe("2026-07-29T21:00:00.000Z");
  });

  it("refuses missing projects, sources and handoffs without writing success evidence", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(project: Project) => void>();
    const commands = createProjectCodexHandoffCommands({ findProject: (id) => id === project.id ? project : undefined, updateProject: update });

    expect(commands.generateCodexHandoff("missing", { sourceType: "delivery-package", sourceId: "missing" })).toBeUndefined();
    expect(commands.generateCodexHandoff(project.id, { sourceType: "delivery-package", sourceId: "missing" })).toBeUndefined();
    expect(commands.generateCodexSessionPack(project.id, "missing")).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
