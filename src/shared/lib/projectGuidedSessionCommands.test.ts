import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectGuidedSessionCommands } from "./projectGuidedSessionCommands";
import { getGuidedWorkSession } from "./projectGuidedWorkSession";
import { guidedSessionFollowUpReviewId } from "./evidenceRouting";

describe("project guided-session commands", () => {
  it("records bounded checklist evidence as needs-review with deterministic identity", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const source = getGuidedWorkSession(project);
    const completedId = source.checklist[0]!.id;
    const commands = createProjectGuidedSessionCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T00:00:00.000Z", makeId: () => "guided-session-fixed" });
    const record = commands.recordGuidedWorkSessionEvidence(project.id, { completedChecklistIds: [completedId, "unknown"], evidenceNote: "  operator proof  " })!;

    expect(record).toMatchObject({ id: "guided-session-fixed", closureState: "needs-review", routingState: "not-routed", evidenceNote: "operator proof" });
    expect(record.completedChecklistIds).toEqual([completedId]);
    expect(record.checklist.filter((item) => item.completed)).toHaveLength(1);
    expect(project.starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(record.id);
  });

  it("routes follow-up evidence into review and resolves the same review on acceptance", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const commands = createProjectGuidedSessionCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T00:10:00.000Z", makeId: () => "guided-session-routing" });
    const record = commands.recordGuidedWorkSessionEvidence(project.id, { completedChecklistIds: [], evidenceNote: "Needs a follow-up." })!;
    const followUp = commands.updateGuidedWorkSessionClosure(project.id, record.id, { closureState: "follow-up", closureNote: "Collect target runtime proof." })!;
    const reviewId = guidedSessionFollowUpReviewId(record.id);
    expect(followUp.routingState).toBe("review-follow-up");
    expect(followUp.routedEntityIds).toContain(reviewId);
    expect(project.starterReviewItems?.find((item) => item.id === reviewId)).toBeDefined();

    const accepted = commands.updateGuidedWorkSessionClosure(project.id, record.id, { closureState: "accepted", closureNote: "Independently verified." })!;
    const resolvedReview = project.starterReviewItems?.find((item) => item.id === reviewId);
    expect(accepted.routingState).toBe("release-proof");
    expect(resolvedReview).toMatchObject({ verificationState: "verified", attribution: { approvalState: "approved" } });
    expect(project.starterOperatingLog?.slice(-2).map((item) => item.type)).toContain("release proof");
  });

  it("refuses missing projects and sessions without recording closure evidence", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>();
    const commands = createProjectGuidedSessionCommands({ findProject: (id) => id === project.id ? project : undefined, updateProject: update });
    expect(commands.recordGuidedWorkSessionEvidence("missing", { completedChecklistIds: [], evidenceNote: "proof" })).toBeUndefined();
    expect(commands.updateGuidedWorkSessionClosure(project.id, "missing", { closureState: "accepted" })).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
