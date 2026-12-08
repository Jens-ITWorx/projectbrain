import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectCodexFeedbackCommands } from "./projectCodexFeedbackCommands";
import { createProjectCodexHandoffCommands } from "./projectCodexHandoffCommands";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

const buildHandoffProject = () => {
  let current = structuredClone(mockProjects[0]!);
  const update = vi.fn<(project: Project) => void>((project) => { current = project; });
  createProjectRepoDesignCommands({ findProject: () => current, updateProject: update }).generateRepoBlueprint(current.id);
  createProjectRepoDeliveryCommands({ findProject: () => current, updateProject: update }).generateRepoDeliveryPackage(current.id, { blueprintId: `repo-blueprint-${current.id}` });
  const deliveryPackage = current.repoDeliveryPackages![0]!;
  createProjectCodexHandoffCommands({ findProject: () => current, updateProject: update }).generateCodexHandoff(current.id, { sourceType: "delivery-package", sourceId: deliveryPackage.id });
  return { getProject: () => current, update, deliveryPackage };
};

describe("project Codex feedback commands", () => {
  it("keeps pasted feedback review-gated and converts only accepted evidence into derived state", () => {
    const { getProject, update, deliveryPackage } = buildHandoffProject();
    const handoff = getProject().codexHandoffs![0]!;
    const commands = createProjectCodexFeedbackCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T22:00:00.000Z" });
    const feedback = commands.saveCodexExecutionFeedback(getProject().id, {
      rawReport: "# Changed files\n- modified README.md\n# Validation output\n- pnpm run typecheck passed\n# Warnings\n- none\n# Unresolved issues\n- none\n# Final status\n- success",
      linkedHandoffId: handoff.id,
      linkedDeliveryPackageId: deliveryPackage.id,
    })!;

    expect(feedback.evidenceStatus).not.toBe("accepted");
    expect(feedback.changedFiles.map((file) => file.path)).toContain("README.md");
    commands.updateCodexExecutionFeedbackStatus(getProject().id, feedback.id, "accepted", "Reviewed against the execution report.");
    const snapshot = getProject().repoStateSnapshots?.find((item) => item.id.includes(feedback.id));
    expect(snapshot).toMatchObject({ inventorySource: "projectbrain-derived", status: "current" });
    expect(snapshot?.summary).toContain("not live filesystem truth");
  });

  it("returns, persists and logs the same feedback follow-up handoff identity", () => {
    const { getProject, update, deliveryPackage } = buildHandoffProject();
    const commands = createProjectCodexFeedbackCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T22:10:00.000Z" });
    const feedback = commands.saveCodexExecutionFeedback(getProject().id, {
      rawReport: "# Changed files\n- modified src/unexpected.ts\n# Validation output\n- pnpm run typecheck failed\n# Unresolved issues\n- typecheck remains blocked\n# Final status\n- failed",
      linkedDeliveryPackageId: deliveryPackage.id,
    })!;
    const followUp = commands.createFollowUpHandoffFromFeedback(getProject().id, feedback.id)!;

    expect(followUp.id).toContain(`follow-up-${feedback.id}`);
    expect(getProject().codexHandoffs?.[0]?.id).toBe(followUp.id);
    expect(getProject().starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(followUp.id);
    expect(followUp.warnings).toContain("Follow-up generated from execution feedback; verify against real repository before editing.");
  });

  it("does not create reviews or feedback from missing and empty inputs", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(project: Project) => void>();
    const commands = createProjectCodexFeedbackCommands({ findProject: () => project, updateProject: update });
    expect(commands.generateHandoffReview(project.id, "missing")).toBeUndefined();
    expect(commands.saveCodexExecutionFeedback(project.id, { rawReport: "   " })).toBeUndefined();
    expect(commands.createFollowUpHandoffFromFeedback(project.id, "missing")).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
