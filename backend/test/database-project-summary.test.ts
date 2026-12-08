import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db/prisma.js";
import { createProject, getProjectBySlugOrId, listProjects } from "../src/repositories/projectsRepository.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
const databaseDescribe = databaseUrl ? describe : describe.skip;
const slug = `summary-proof-${Date.now()}`;

databaseDescribe("project summary list (database)", () => {
  afterAll(async () => {
    await prisma.project.deleteMany({ where: { slug } });
    await prisma.$disconnect();
  });

  it("counts non-archived sources and enabled skills without loading full relations", async () => {
    await createProject({ id: slug, name: "Summary proof", description: "Resource efficiency proof", domain: "test", primaryGoal: "Prove lean summaries", targetAudience: "Maintainers" });
    const project = await prisma.project.findUniqueOrThrow({ where: { slug }, include: { workspaceState: true } });
    const notes = (project.workspaceState?.notesJson ?? {}) as Record<string, unknown>;
    const setupState = { ...((notes.setupState as Record<string, unknown> | undefined) ?? {}), codexSkills: [{ id: "a", enabled: true }, { id: "b", enabled: false }, { id: "c", enabled: true }, "invalid"] };
    await prisma.workspaceState.update({ where: { projectId: project.id }, data: { notesJson: { ...notes, setupState } } });
    await prisma.projectSource.createMany({ data: [
      { projectId: project.id, title: "Active", content: "x".repeat(10_000), summary: "s", status: "processed" },
      { projectId: project.id, title: "Archived", content: "y", summary: "s", status: "archived" },
    ] });

    const summary = (await listProjects()).find((candidate) => candidate.id === slug);
    expect(summary?.resourceCounts.sources).toBe(1);
    expect(summary?.resourceCounts.enabledSkills).toBe(2);

    // The detail view still derives the same counts from the full relations.
    const detail = await getProjectBySlugOrId(slug);
    expect(detail?.resourceCounts.sources).toBe(1);
    expect(detail?.resourceCounts.enabledSkills).toBe(2);
  });

  it("treats a missing or non-array skills value as zero", async () => {
    const project = await prisma.project.findUniqueOrThrow({ where: { slug }, include: { workspaceState: true } });
    const notes = (project.workspaceState?.notesJson ?? {}) as Record<string, unknown>;
    await prisma.workspaceState.update({ where: { projectId: project.id }, data: { notesJson: { ...notes, setupState: { codexSkills: { enabled: true } } } } });
    const summary = (await listProjects()).find((candidate) => candidate.id === slug);
    expect(summary?.resourceCounts.enabledSkills).toBe(0);
  });
});
