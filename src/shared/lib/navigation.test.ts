import { describe, expect, it } from "vitest";
import { getAdvancedNavigationGroups, getNavigationBreadcrumbs, getNavigationGroups, getNavigationItemForPath, getPrimaryMobileNavigation, getPrimaryNavigationGroups, getProjectIdFromPath, isNavigationPathActive } from "./navigation";

describe("project navigation matching", () => {
  it("presents the workspace as the user-facing task entry point", () => {
    expect(getNavigationItemForPath("/projects/widefrog/workspace", "widefrog")?.label)
      .toBe("Opdracht geven");
  });

  it("builds intent-first breadcrumbs for the workspace", () => {
    expect(getNavigationBreadcrumbs("/projects/widefrog/workspace", "widefrog", "WideFrog").map((crumb) => crumb.label))
      .toEqual(["Projecten", "WideFrog", "Opdracht geven"]);
  });

  it("keeps global breadcrumbs concise", () => {
    expect(getNavigationBreadcrumbs("/projects", "widefrog"))
      .toEqual([{ label: "Projecten", path: "/projects" }]);
    expect(getNavigationBreadcrumbs("/platform", undefined))
      .toEqual([{ label: "Platformbeheer", path: "/platform" }]);
  });

  it("does not expose broken project-scoped links before a project is selected", () => {
    const paths = getNavigationGroups(undefined).flatMap((group) => group.items.map((item) => item.path));
    expect(paths).toEqual(expect.arrayContaining(["/projects", "/settings"]));
    expect(paths.some((path) => path.startsWith("/projects/") && path !== "/projects")).toBe(false);
  });

  it("keeps the default project navigation to exactly five user intents plus project switching", () => {
    const primary = getPrimaryNavigationGroups("widefrog").flatMap((group) => group.items.map((item) => item.label));
    const advanced = getAdvancedNavigationGroups("widefrog").flatMap((group) => group.items.map((item) => item.label));

    expect(primary).toEqual(["Overzicht", "Opdracht geven", "Jouw aandacht", "Resultaten", "Activiteit", "Alle projecten", "Nieuw project"]);
    expect(advanced).toContain("Auto Mode-beheer");
    expect(advanced).toContain("Bevindingen");
    expect(advanced).toContain("Systeemstatus");
    expect(advanced).toContain("Uitvoeringscyclus");
    expect(primary).not.toContain("Repository");
    expect(primary).not.toContain("Auto Mode");
  });

  it("derives five mobile project intents from the project in the current route", () => {
    const routeProjectId = getProjectIdFromPath("/projects/geointel/workspace");
    const paths = getPrimaryMobileNavigation(routeProjectId).map((item) => item.path);

    expect(routeProjectId).toBe("geointel");
    expect(paths).toEqual([
      "/projects/geointel/overview",
      "/projects/geointel/workspace",
      "/projects/geointel/attention",
      "/projects/geointel/results",
      "/projects/geointel/history",
    ]);
    expect(paths.some((path) => path.includes("mcp-capability-canary"))).toBe(false);
  });

  it("keeps the Auto Mode console available as a technical route", () => {
    expect(getNavigationItemForPath("/projects/widefrog/auto", "widefrog")?.label)
      .toBe("Auto Mode-beheer");
  });

  it("keeps a single opdracht under Jouw aandacht in the menu and names it in the breadcrumb", () => {
    expect(getNavigationBreadcrumbs("/projects/widefrog/initiatives/init-wide-reliability", "widefrog", "WideFrog").map((crumb) => crumb.label))
      .toEqual(["Projecten", "WideFrog", "Opdracht"]);
  });

  it("maps technical history deep links back to Activity in normal breadcrumbs", () => {
    expect(getNavigationBreadcrumbs("/projects/widefrog/history-technical", "widefrog", "WideFrog").map((crumb) => crumb.label))
      .toEqual(["Projecten", "WideFrog", "Activiteit"]);
  });

  it("decodes project route ids safely and ignores the project creation route", () => {
    expect(getProjectIdFromPath("/projects/my%20project/history")).toBe("my project");
    expect(getProjectIdFromPath("/projects/new")).toBeUndefined();
    expect(getProjectIdFromPath("/portfolio")).toBeUndefined();
  });

  it("matches nested navigation routes without matching similarly prefixed siblings", () => {
    expect(isNavigationPathActive("/projects/widefrog/history/entry", "/projects/widefrog/history")).toBe(true);
    expect(isNavigationPathActive("/projects/widefrog/history-old", "/projects/widefrog/history")).toBe(false);
  });
});
