import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "./mock-data";
import type { Project } from "./model";
import { createProjectSourceCommands } from "./projectSourceCommands";

const timestamp = "2026-07-29T21:00:00.000Z";

describe("project source commands", () => {
  it("captures source text, inferred assets and matching context packs atomically", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const commands = createProjectSourceCommands({
      findProject: () => project,
      updateProject,
      now: () => timestamp,
      epoch: () => 42,
      getContextPacks: () => project.starterContextPacks ?? [],
    });

    const source = commands.addProjectSource(project.id, {
      title: "Architecture API evidence",
      kind: "text",
      inputMode: "paste",
      text: "Architecture API workflow with ![diagram](https://example.test/flow.png)",
      assetFiles: [{ name: "contract.pdf", type: "application/pdf", size: 128 }],
    });

    expect(source).toMatchObject({ id: `src-${project.id}-42`, status: "processed", createdAt: timestamp });
    expect(source?.suggestedDocumentationTargets).toEqual(expect.arrayContaining(["API contract docs", "architecture docs"]));
    const updated = updateProject.mock.calls[0]![0];
    expect(updated.mediaAssets).toHaveLength((project.mediaAssets?.length ?? 0) + 2);
    expect(updated.mediaAssets?.slice(0, 2).map((asset) => asset.sourceId)).toEqual([source?.id, source?.id]);
    expect(updated.starterOperatingLog?.at(-1)?.linkedEntityIds).toContain(source?.id);
  });

  it("promotes a captured source once and archives it with evidence", () => {
    const base = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => void>();
    const capture = createProjectSourceCommands({ findProject: () => base, updateProject, now: () => timestamp, epoch: () => 7 });
    const source = capture.addProjectSource(base.id, { title: "Release note", kind: "text", inputMode: "paste", text: "Release workflow evidence" })!;
    let current = updateProject.mock.calls[0]![0];
    const promote = createProjectSourceCommands({ findProject: () => current, updateProject, now: () => timestamp });
    promote.promoteSourceToReview(base.id, source.id);
    current = updateProject.mock.calls.at(-1)![0];

    expect(current.sourceLibrary?.[0]).toMatchObject({ status: "queued", createdReviewItemId: `rq-source-${source.id}` });
    expect(current.starterReviewItems?.filter((item) => item.id === `rq-source-${source.id}`)).toHaveLength(1);

    const duplicatePromotion = createProjectSourceCommands({ findProject: () => current, updateProject, now: () => timestamp });
    expect(duplicatePromotion.promoteSourceToReview(base.id, source.id)).toBe(false);
    expect(updateProject).toHaveBeenCalledTimes(2);

    expect(createProjectSourceCommands({ findProject: () => current, updateProject, now: () => timestamp }).archiveProjectSource(base.id, source.id)).toBe(true);
    expect(updateProject.mock.calls.at(-1)![0].sourceLibrary?.[0]?.status).toBe("archived");
  });

  it("does not report a saved source when persistence rejects the update", () => {
    const project = structuredClone(mockProjects[0]!);
    const updateProject = vi.fn<(project: Project) => boolean>(() => false);
    const commands = createProjectSourceCommands({ findProject: () => project, updateProject, now: () => timestamp, epoch: () => 99 });

    expect(commands.addProjectSource(project.id, { title: "Rejected", kind: "text", inputMode: "paste", text: "Not persisted" })).toBeUndefined();
    expect(updateProject).toHaveBeenCalledOnce();
  });
});
