import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project, RepoDeliveryPackage, RepoExpansionBrief } from "./model";
import { createProjectRepositoryIntakeCommands } from "./projectRepositoryIntakeCommands";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

const buildHarness = () => {
  let project = structuredClone(mockProjects[0]!);
  const update = vi.fn<(next: Project) => void>((next) => { project = next; });
  const design = createProjectRepoDesignCommands({ findProject: () => project, updateProject: update });
  const delivery = createProjectRepoDeliveryCommands({ findProject: () => project, updateProject: update });
  const commands = createProjectRepositoryIntakeCommands({
    findProject: () => project, updateProject: update,
    generateExpansionBrief: design.generateRepoExpansionBrief,
    generateDeliveryPackage: delivery.generateRepoDeliveryPackage,
    now: () => "2026-07-30T03:00:00.000Z",
  });
  return { getProject: () => project, update, commands };
};

describe("project repository-intake commands", () => {
  it("stores trimmed imported evidence with explicit non-live-truth logging", () => {
    const { getProject, commands } = buildHarness();
    const intake = commands.saveRepositoryIntake(getProject().id, { rawInput: "  package.json\nsrc/App.tsx\nbackend/server.ts\n  ", title: "Imported tree" })!;
    expect(intake.parsedEntries.map((entry) => entry.path)).toEqual(expect.arrayContaining(["package.json", "src/App.tsx", "backend/server.ts"]));
    expect(getProject().repositoryIntakes?.[0]?.id).toBe(intake.id);
    expect(getProject().starterOperatingLog?.at(-1)?.summary).toContain("not live disk truth");
  });

  it("preserves intake and gap traceability in authorized downstream artifacts", () => {
    const { getProject, commands } = buildHarness();
    const intake = commands.saveRepositoryIntake(getProject().id, { rawInput: "package.json\nsrc/App.tsx\nbackend/server.ts" })!;
    const expansionGap = intake.gaps.find((gap) => gap.canCreateExpansionBrief)!;
    const deliveryGap = intake.gaps.find((gap) => gap.canCreateDeliveryPackage && gap.suggestedFiles.length > 0)!;
    expect(expansionGap).toBeDefined();
    expect(deliveryGap).toBeDefined();
    const brief = commands.createRepoExpansionFromGap(getProject().id, intake.id, expansionGap.id)!;
    expect(brief.linkedRepositoryIntakeIds).toContain(intake.id);
    expect(brief.linkedRepositoryGapIds).toContain(expansionGap.id);
    const delivery = commands.createRepoDeliveryPackageFromGap(getProject().id, intake.id, deliveryGap.id)!;
    expect(delivery.linkedRepositoryIntakeIds).toContain(intake.id);
    expect(delivery.linkedRepositoryGapIds).toContain(deliveryGap.id);
    expect(delivery.title).toContain(deliveryGap.title);
  });

  it("refuses blank imports, archived intakes and unauthorized gaps without invoking generators", () => {
    const project = structuredClone(mockProjects[0]!);
    const gap = { id: "gap-locked", severity: "important" as const, area: "documentation" as const, title: "Locked", description: "No downstream generation.", suggestedFiles: ["README.md"], linkedSkillIds: [], suggestedAction: "Review manually.", canCreateExpansionBrief: false, canCreateDeliveryPackage: false };
    project.repositoryIntakes = [{ id: "intake-locked", projectId: project.id, title: "Archived", createdAt: "now", updatedAt: "now", sourceType: "file-list", rawInput: "README.md", parsedEntries: [], detectedStack: [], detectedPackageManagers: [], detectedFrameworks: [], detectedRuntime: [], detectedDocs: [], detectedConfigFiles: [], detectedTestSetup: [], detectedDockerSetup: [], detectedDatabaseSetup: [], detectedCiSetup: [], confidence: 0, manifestInsights: [], skillMappings: [], linkedSourceIds: [], linkedSkillIds: [], gaps: [gap], notes: [], status: "archived", attribution: { createdBy: "chatgpt", approvalState: "pending" } }];
    const update = vi.fn<(next: Project) => void>();
    const expansion = vi.fn<() => RepoExpansionBrief | undefined>();
    const delivery = vi.fn<() => RepoDeliveryPackage | undefined>();
    const commands = createProjectRepositoryIntakeCommands({ findProject: () => project, updateProject: update, generateExpansionBrief: expansion, generateDeliveryPackage: delivery });
    expect(commands.saveRepositoryIntake(project.id, { rawInput: "  " })).toBeUndefined();
    expect(commands.createRepoExpansionFromGap(project.id, "intake-locked", gap.id)).toBeUndefined();
    expect(commands.createRepoDeliveryPackageFromGap(project.id, "intake-locked", gap.id)).toBeUndefined();
    expect(expansion).not.toHaveBeenCalled();
    expect(delivery).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
