import { describe, expect, it } from "vitest";
import { mockProjects } from "./mock-data";
import { buildProjectSearchResults } from "./projectSearch";

describe("project search read model", () => {
  it("isolates selector-backed results by requested project", () => {
    const widefrog = mockProjects.find((project) => project.id === "widefrog");
    const nebula = mockProjects.find((project) => project.id === "nebula");
    expect(widefrog).toBeDefined();
    expect(nebula).toBeDefined();

    const widefrogResults = buildProjectSearchResults(widefrog!);
    const nebulaResults = buildProjectSearchResults(nebula!);

    expect(widefrogResults.some((result) => result.type === "knowledge")).toBe(true);
    expect(nebulaResults.some((result) => result.type === "knowledge")).toBe(false);
    expect(nebulaResults.every((result) => result.projectId === nebula!.id)).toBe(true);
  });

  it("keeps every generated route inside the requested project", () => {
    const project = mockProjects[0]!;
    const results = buildProjectSearchResults(project);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((result) => result.route.includes(`/projects/${project.id}/`))).toBe(true);
  });
});
