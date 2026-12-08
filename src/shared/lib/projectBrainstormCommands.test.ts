import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import { createProjectBrainstormCommands } from "./projectBrainstormCommands";
import type { Project } from "./model";

const seed = {
  title: "Durable execution",
  prompt: "Explore a safe implementation and recovery path.",
  scope: "architecture" as const,
  mode: "stress-test" as const,
};

describe("project brainstorm commands", () => {
  it("persists a created session and its operating-log evidence", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectBrainstormCommands({ findProject: () => project, updateProject });

    const session = commands.createBrainstorm(project.id, seed, "manual");

    expect(session).toBeDefined();
    expect(updateProject).toHaveBeenCalledOnce();
    const updated = updateProject.mock.calls[0]![0];
    expect(updated.brainstorms?.[0]?.id).toBe(session?.id);
    expect(updated.starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(session?.id);
  });

  it("updates only the selected session with the injected timestamp", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectBrainstormCommands({
      findProject: () => project,
      updateProject,
      now: () => "2026-07-29T20:30:00.000Z",
    });
    const created = commands.createBrainstorm(project.id, seed)!;
    const withSession = updateProject.mock.calls[0]![0];
    updateProject.mockClear();
    const updateCommands = createProjectBrainstormCommands({ findProject: () => withSession, updateProject, now: () => "2026-07-29T20:30:00.000Z" });

    updateCommands.updateBrainstorm(project.id, { ...created, title: "Reviewed direction" });

    expect(updateProject.mock.calls[0]![0].brainstorms?.[0]).toMatchObject({
      id: created.id,
      title: "Reviewed direction",
      updatedAt: "2026-07-29T20:30:00.000Z",
    });
  });

  it("does not mutate state when project or session is missing", () => {
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectBrainstormCommands({ findProject: () => undefined, updateProject });
    expect(commands.createBrainstorm("missing", seed)).toBeUndefined();
    commands.convertBrainstormToFeature("missing", "missing-session");
    expect(updateProject).not.toHaveBeenCalled();
  });
});
