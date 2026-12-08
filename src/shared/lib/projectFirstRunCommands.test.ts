import { describe, expect, it, vi } from "vitest";
import type { Project } from "./model";
import { createProjectFirstRunGenerationCommands } from "./projectFirstRunGenerationCommands";
import { createProjectFirstRunLifecycleCommands } from "./projectFirstRunLifecycleCommands";
import { createProjectFromFirstRunDraft, defaultFirstRunWizardDraft } from "./projectWizard";

const harness = () => {
  let project = createProjectFromFirstRunDraft({ ...defaultFirstRunWizardDraft, name: "First Run Test", description: "First-run command evidence.", primaryGoal: "Deliver a tested first slice.", firstSlice: "Build the first vertical slice." });
  const update = vi.fn<(next: Project) => void>((next) => { project = next; });
  return { getProject: () => project, update };
};

describe("project first-run commands", () => {
  it("keeps the complete repository and documentation profile in the generated setup state", () => {
    const project = createProjectFromFirstRunDraft({
      ...defaultFirstRunWizardDraft,
      name: "Durable setup",
      description: "A complete first-run setup that must survive a backend round-trip.",
      primaryGoal: "Persist every wizard decision.",
      targetAudience: "Project owners",
      preferredStack: "React, Fastify, PostgreSQL",
      repoPath: "Acme/durable-setup",
      documentationDepth: "full",
      secondaryGoals: ["Keep setup inspectable"],
      constraints: ["Never report success before persistence"],
    });

    expect(project.dna.goals).toEqual(["Persist every wizard decision.", "Keep setup inspectable"]);
    expect(project.dna.targetAudience).toBe("Project owners");
    expect(project.constraints?.[0]?.description).toBe("Never report success before persistence");
    expect(project.firstRun).toMatchObject({
      documentationDepth: "Full - exhaustive design system",
      repositoryProfile: {
        preferredStack: "React, Fastify, PostgreSQL",
        repository: "Acme/durable-setup",
      },
    });
    expect(project.firstRun?.recommendedDocs).toContain("Operations Manual");
  });

  it("updates only known actions and review targets", () => {
    const { getProject, update } = harness();
    const commands = createProjectFirstRunLifecycleCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-30T04:00:00.000Z" });
    const action = getProject().firstRun!.nextActions[0]!;
    expect(commands.markFirstRunActionDone(getProject().id, "missing")).toBe(false);
    expect(commands.markFirstRunActionDone(getProject().id, action.id)).toBe(true);
    expect(getProject().firstRun?.nextActions.find((item) => item.id === action.id)?.status).toBe("done");
    expect(commands.decideStarterReviewItem(getProject().id, "missing", "accepted")).toBe(false);
    const review = getProject().starterReviewItems![0]!;
    expect(commands.decideStarterReviewItem(getProject().id, review.id, "accepted", "Operator verified.")).toBe(true);
    expect(getProject().starterReviewItems?.find((item) => item.id === review.id)).toMatchObject({ verificationState: "verified", attribution: { approvalState: "approved" } });
  });

  it("creates one traceable starter sprint and rejects a duplicate generated identity", () => {
    const { getProject, update } = harness();
    const commands = createProjectFirstRunGenerationCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-30T04:10:00.000Z", makeSprintId: () => "first-run-sprint-fixed" });
    expect(commands.runFirstRunStarterSprint(getProject().id)).toBe("first-run-sprint-fixed");
    const sprint = getProject().firstRun?.sprints?.find((item) => item.id === "first-run-sprint-fixed");
    expect(sprint).toBeDefined();
    if (!sprint) throw new Error("Expected the generated first-run sprint to be persisted.");
    expect(sprint.generatedReviewItemIds).toEqual(["rq-first-run-sprint-fixed"]);
    expect(getProject().starterReviewItems?.find((item) => item.id === sprint.generatedReviewItemIds[0])).toMatchObject({ verificationState: "needs evidence", attribution: { approvalState: "pending" } });
    const writes = update.mock.calls.length;
    expect(commands.runFirstRunStarterSprint(getProject().id)).toBeUndefined();
    expect(update).toHaveBeenCalledTimes(writes);
  });

  it("upserts the first implementation task while preserving review identity and approval", () => {
    const { getProject, update } = harness();
    const first = createProjectFirstRunGenerationCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-30T04:20:00.000Z" }).generateFirstImplementationTask(getProject().id)!;
    createProjectFirstRunLifecycleCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-30T04:25:00.000Z" }).decideStarterReviewItem(getProject().id, first.id, "accepted");
    const refreshed = createProjectFirstRunGenerationCommands({ findProject: getProject, updateProject: update, now: () => "2026-07-30T04:30:00.000Z" }).generateFirstImplementationTask(getProject().id)!;
    expect(refreshed.id).toBe(first.id);
    expect(refreshed.createdAt).toBe(first.createdAt);
    expect(refreshed.updatedAt).toBe("2026-07-30T04:30:00.000Z");
    expect(refreshed.attribution.approvalState).toBe("approved");
    expect(getProject().starterReviewItems?.filter((item) => item.id === first.id)).toHaveLength(1);
  });
});
