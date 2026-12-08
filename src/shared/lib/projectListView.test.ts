import { describe, expect, it } from "vitest";
import { readProjectListView, updateProjectListView, projectMatchesQuery } from "./projectListView";

describe("project list view", () => {
  it("restores a shared or reloaded view", () => {
    expect(readProjectListView(new URLSearchParams("q=hello&sort=name&filter=blocked")))
      .toEqual({ query: "hello", sort: "name", filter: "blocked" });
  });
  it("supports health and blocker sorting as durable URL state", () => {
    expect(readProjectListView(new URLSearchParams("sort=health"))).toEqual({ query: "", sort: "health", filter: "all" });
    expect(readProjectListView(new URLSearchParams("sort=blockers"))).toEqual({ query: "", sort: "blockers", filter: "all" });
  });
  it("falls back safely for invalid options", () => {
    expect(readProjectListView(new URLSearchParams("sort=broken&filter=broken")))
      .toEqual({ query: "", sort: "recommended", filter: "all" });
  });
  it("clears selection atomically while preserving sort and unrelated parameters", () => {
    const initial = new URLSearchParams("q=old&filter=blocked&sort=name&source=bookmark");
    const next = updateProjectListView(initial, { q: "", filter: "all" });
    expect(next.toString()).toBe("sort=name&source=bookmark");
    expect(initial.get("q")).toBe("old");
  });
  it("matches words across project fields and slug", () => {
    const project = { id: "infra-binder", name: "InfraBinder", description: "Encrypted backups", domain: "Infrastructure" };
    expect(projectMatchesQuery(project, "  BACKUPS infra-binder ")).toBe(true);
    expect(projectMatchesQuery(project, "backups missing")).toBe(false);
  });
});
