import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectBrowserBridgeCommands } from "./projectBrowserBridgeCommands";
import { createProjectCodexHandoffCommands } from "./projectCodexHandoffCommands";
import { createProjectRepoDeliveryCommands } from "./projectRepoDeliveryCommands";
import { createProjectRepoDesignCommands } from "./projectRepoDesignCommands";

const buildSessionPackProject = () => {
  let current = structuredClone(mockProjects[0]!);
  const update = vi.fn<(project: Project) => void>((project) => { current = project; });
  createProjectRepoDesignCommands({ findProject: () => current, updateProject: update }).generateRepoBlueprint(current.id);
  createProjectRepoDeliveryCommands({ findProject: () => current, updateProject: update }).generateRepoDeliveryPackage(current.id, { blueprintId: `repo-blueprint-${current.id}` });
  const deliveryPackage = current.repoDeliveryPackages![0]!;
  const handoffCommands = createProjectCodexHandoffCommands({ findProject: () => current, updateProject: update });
  const handoff = handoffCommands.generateCodexHandoff(current.id, { sourceType: "delivery-package", sourceId: deliveryPackage.id })!;
  handoffCommands.generateCodexSessionPack(current.id, handoff.id);
  return { getProject: () => current, update };
};

describe("project Browser Bridge commands", () => {
  it("creates a traceable session and records explicit status transitions", () => {
    const { getProject, update } = buildSessionPackProject();
    const pack = getProject().codexSessionPacks![0]!;
    const commands = createProjectBrowserBridgeCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T23:00:00.000Z" });
    const session = commands.createBrowserBridgeSession(getProject().id, pack.id, "chatgpt")!;
    expect(session).toMatchObject({ linkedSessionPackId: pack.id, linkedHandoffId: pack.linkedHandoffId, status: "prepared", archived: false });
    expect(session.notes).toContain("evidence still requires review");

    commands.updateBrowserBridgeSessionStatus(getProject().id, session.id, "archived");
    expect(getProject().browserBridgeSessions?.[0]).toMatchObject({ status: "archived", archived: true });
    expect(getProject().browserBridgeSessions?.[0]?.statusTimeline.at(-1)?.status).toBe("archived");
  });

  it("trims pasted responses and always creates review-gated feedback with complete linkage", () => {
    const { getProject, update } = buildSessionPackProject();
    const pack = getProject().codexSessionPacks![0]!;
    const commands = createProjectBrowserBridgeCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-29T23:10:00.000Z" });
    const session = commands.createBrowserBridgeSession(getProject().id, pack.id, "codex-web")!;
    const response = "  # Changed files\n- modified README.md\n# Validation output\n- pnpm run typecheck passed\n# Final status\n- success  ";
    const pasted = commands.pasteBrowserBridgeResponse(getProject().id, session.id, response)!;
    expect(pasted.responseText).toBe(response.trim());

    const feedback = commands.createExecutionFeedbackFromBridge(getProject().id, session.id)!;
    expect(feedback).toMatchObject({ evidenceStatus: "needs-review", linkedHandoffId: pack.linkedHandoffId, linkedDeliveryPackageId: pack.linkedDeliveryPackageId });
    expect(feedback.warnings).toContain("Browser Bridge feedback is user-pasted evidence and must be reviewed before acceptance.");
    expect(getProject().browserBridgeSessions?.[0]).toMatchObject({ status: "feedback-created", linkedFeedbackId: feedback.id });
    expect(getProject().starterOperatingLog?.at(-1)?.linkedEntityIds).toEqual(expect.arrayContaining([session.id, feedback.id]));
  });

  it("refuses missing packs, sessions and blank responses without success writes", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(project: Project) => void>();
    const commands = createProjectBrowserBridgeCommands({ findProject: () => project, updateProject: update });
    expect(commands.createBrowserBridgeSession(project.id, "missing", "manual")).toBeUndefined();
    expect(commands.pasteBrowserBridgeResponse(project.id, "missing", "result")).toBeUndefined();
    expect(commands.createExecutionFeedbackFromBridge(project.id, "missing", "result")).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
