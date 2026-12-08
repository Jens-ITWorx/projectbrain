import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectSkillCommands } from "./projectSkillCommands";

describe("project skill commands", () => {
  it("upserts manual skill state and records the affected identity", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const commands = createProjectSkillCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T02:00:00.000Z" });
    expect(commands.setProjectSkillEnabled(project.id, "repo-foundation-build", false, "Temporarily disabled.")).toBe(true);
    expect(project.codexSkills?.find((item) => item.skillId === "repo-foundation-build")).toMatchObject({ enabled: false, source: "manual", notes: "Temporarily disabled." });
    expect(project.starterOperatingLog?.at(-1)?.linkedEntityIds).toEqual(["repo-foundation-build"]);
  });

  it("applies recommendations and replaces a selection without duplicates", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const commands = createProjectSkillCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T02:10:00.000Z" });
    expect(commands.applyRecommendedProjectSkills(project.id)).toBe(true);
    expect(project.starterOperatingLog?.at(-1)?.title).toBe("Recommended Codex skills applied");
    expect(commands.updateProjectSkillSelection(project.id, { skillId: "repo-foundation-build", enabled: true, source: "manual", updatedAt: "stale" })).toBe(true);
    expect(project.codexSkills?.filter((item) => item.skillId === "repo-foundation-build")).toHaveLength(1);
    expect(project.codexSkills?.find((item) => item.skillId === "repo-foundation-build")?.updatedAt).toBe("2026-07-30T02:10:00.000Z");
  });

  it("refuses missing projects and blank skill identities without writes", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>();
    const commands = createProjectSkillCommands({ findProject: (id) => id === project.id ? project : undefined, updateProject: update });
    expect(commands.setProjectSkillEnabled("missing", "repo-foundation-build", true)).toBe(false);
    expect(commands.updateProjectSkillSelection(project.id, { skillId: " ", enabled: true, source: "manual", updatedAt: "stale" })).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});
