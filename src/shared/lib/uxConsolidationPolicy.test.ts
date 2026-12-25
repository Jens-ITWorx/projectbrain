import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("current UX consolidation contract", () => {
  it("keeps system status capability-first and runnerless", () => {
    const runtime = source("src/features/projects/pages/RuntimeReadiness.tsx");
    expect(runtime).toContain("Systeemstatus");
    expect(runtime).toContain("ondertekende webhook zonder runner");
    expect(runtime).toContain("geverifieerd ontvangstbewijs");
    expect(runtime).not.toContain("deploy-unraid-single.sh");
    expect(runtime).not.toContain("git pull --ff-only gitea main");
    expect(runtime).not.toContain("Default remains mock");
    expect(runtime).not.toContain("Tower deployment runbook");
  });

  it("keeps human attention canonical on portfolio home", () => {
    const home = source("src/features/portfolio/pages/PortfolioHome.tsx");
    expect(home.match(/Jouw aandacht/g)?.length ?? 0).toBe(1);
    expect(home).not.toContain('["needsYou", "Jouw aandacht"]');
    expect(home).not.toContain("Overige aandachtspunten");
  });

  it("shows existing work before accepting another assignment", () => {
    const workspace = source("src/features/projects/pages/Workspace.tsx");
    const currentWork = workspace.indexOf("{workState.label}");
    const requestField = workspace.indexOf('id="project-request"');
    expect(currentWork).toBeGreaterThan(-1);
    expect(requestField).toBeGreaterThan(currentWork);
    expect(workspace).toContain("Lopend werk blijft bestaan");
  });

  it("keeps results outcome-first", () => {
    const results = source("src/features/projects/pages/ProjectResults.tsx");
    expect(results).toContain("Wat ProjectBrain daadwerkelijk heeft opgeleverd");
    expect(results).toContain("Uitgerold");
    expect(results).toContain("Geverifieerd");
    expect(results).not.toContain("unieke gewijzigde bestanden");
  });

  it("folds decisions into Project Knowledge", () => {
    const decisions = source("src/features/decisions/pages/Decisions.tsx");
    expect(decisions).toContain("/knowledge?view=decisions");
    expect(decisions).not.toContain("New Decision");
    expect(decisions).not.toContain("Architecture Decision Record");
  });

  it("keeps project catalog sorting aligned with the product contract", () => {
    const listView = source("src/shared/lib/projectListView.ts");
    expect(listView).toContain('"health"');
    expect(listView).toContain('"blockers"');
    const projects = source("src/features/projects/pages/Projects.tsx");
    expect(projects).toContain('label: "Gezondheid"');
    expect(projects).toContain('label: "Blokkades"');
  });

  it("keeps command palette context-first", () => {
    const menu = source("src/components/layout/CommandMenu.tsx");
    expect(menu).toContain('heading="Dit project"');
    expect(menu).toContain('projectRoutePath(navigationProjectId, "activity")');
    expect(menu).not.toContain("Saved views");
    expect(menu).not.toContain("Bugs, taken en besluiten");
  });

  it("does not treat the historical UX audit as current truth", () => {
    const audit = source("src/shared/lib/productExperienceAudit.ts");
    expect(audit).toContain("Current product audit only");
    expect(audit).toContain('status: "watch"');
    expect(audit).not.toContain("px-060");
  });
});
