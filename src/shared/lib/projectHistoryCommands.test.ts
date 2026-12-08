import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project, ReleaseArchiveRecord, ReviewDecisionReceiptRecord } from "./model";
import { createProjectHistoryCommands } from "./projectHistoryCommands";

const receipt = (projectId: string): ReviewDecisionReceiptRecord => ({
  id: "receipt-1", projectId: "foreign-project", createdAt: "", mode: "local-runtime", action: "Accept",
  reviewItemId: "review-1", reviewTitle: "Review item", statusLabel: "Accepted", summary: "Decision stored",
  affectedAreas: ["runtime"], stateDelta: ["pending -> accepted"], proofTrail: ["operator confirmation"],
  nextStep: "Continue validation", routes: [{ label: "History", route: `/projects/${projectId}/history`, intent: "audit" }],
  confidenceLabel: "High", riskNote: "Requires target proof.",
});

const archive = (): ReleaseArchiveRecord => ({
  id: "archive-1", projectId: "foreign-project", title: "Release evidence", summary: "Local evidence bundle",
  filename: "release.md", markdown: "# Release", createdAt: "", updatedAt: "", createdBy: "operator",
  source: "project-history", status: "needs-review", decision: "hold", verdictLabel: "Evidence watch",
  evidenceRecordIds: ["receipt-1"], buildMetadata: [], tagChecklistFilename: "tag-checklist.md",
});

describe("project history commands", () => {
  it("hides each history entry once and refuses blank or repeated deletes", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const commands = createProjectHistoryCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T01:00:00.000Z", makeLogId: () => "log-hide-fixed" });
    expect(commands.deleteProjectHistoryEntry(project.id, "history-1")).toBe(true);
    expect(commands.deleteProjectHistoryEntry(project.id, "history-1")).toBe(false);
    expect(commands.deleteProjectHistoryEntry(project.id, "   ")).toBe(false);
    expect(project.hiddenHistoryEntryIds?.filter((id) => id === "history-1")).toHaveLength(1);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("upserts receipts and release archives under the requested project identity", () => {
    let project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>((next) => { project = next; });
    const commands = createProjectHistoryCommands({ findProject: () => project, updateProject: update, now: () => "2026-07-30T01:10:00.000Z" });
    expect(commands.recordReviewDecisionReceipt(project.id, receipt(project.id))).toBe(true);
    expect(project.reviewDecisionReceipts?.[0]).toMatchObject({ id: "receipt-1", projectId: project.id, createdAt: "2026-07-30T01:10:00.000Z" });
    const stored = commands.saveReleaseArchiveRecord(project.id, archive())!;
    expect(stored).toMatchObject({ id: "archive-1", projectId: project.id, createdAt: "2026-07-30T01:10:00.000Z", updatedAt: "2026-07-30T01:10:00.000Z" });
    expect(project.starterOperatingLog?.at(-1)?.linkedEntityIds).toEqual(["archive-1", "receipt-1"]);
  });

  it("rejects missing projects and incomplete evidence identities without success writes", () => {
    const project = structuredClone(mockProjects[0]!);
    const update = vi.fn<(next: Project) => void>();
    const commands = createProjectHistoryCommands({ findProject: (id) => id === project.id ? project : undefined, updateProject: update });
    expect(commands.deleteProjectHistoryEntry("missing", "history-1")).toBe(false);
    expect(commands.recordReviewDecisionReceipt(project.id, { ...receipt(project.id), reviewItemId: "" })).toBe(false);
    expect(commands.saveReleaseArchiveRecord(project.id, { ...archive(), id: "" })).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
