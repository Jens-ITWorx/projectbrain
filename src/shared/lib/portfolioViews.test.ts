import { describe, expect, it } from "vitest";
import { applyPortfolioView } from "./portfolioViews";
import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import type { SavedView } from "@/shared/api/operatingSystemTypes";

const freshLastSync = new Date().toISOString();

const model = {
  pinnedProjectIds: ["p1"],
  projects: [
    { id: "p1", name: "One", health: 90, healthStatus: "healthy", lastSync: freshLastSync, status: "active", activeFindingCount: 0, criticalFindingCount: 0, warningFindingCount: 0, regressedFindingCount: 0 },
    { id: "p2", name: "Two", health: 30, healthStatus: "risk", lastSync: "2020-09-01T12:00:00.000Z", status: "active", activeFindingCount: 2, criticalFindingCount: 1, warningFindingCount: 1, regressedFindingCount: 0 },
  ],
  sections: {
    needsYou: [{ id: "attention:p2", projectId: "p2", title: "Two", summary: "Decision", route: "/projects/p2/attention" }],
    running: [{ id: "running:p1", projectId: "p1", title: "One", summary: "Working", route: "/projects/p1" }],
    recovering: [], stalled: [], atRisk: [{ id: "priority:finding", projectId: "p1", title: "Finding", summary: "Risk", route: "/projects/p1/findings" }],
    recentlyDelivered: [], releaseReady: [], needsDeployment: [],
    autonomousCoverage: { enabledProjects: 2, activeProjects: 1, claimableProjects: 1, blockedProjects: 0, stalledProjects: 0 },
  },
} as PortfolioControlPlane;

const view = (focus: string) => ({ id: focus, ownerKey: "owner", name: focus, scope: "portfolio", filtersJson: { focus }, isPinned: false, createdAt: "2026-09-12T12:00:00.000Z", updatedAt: "2026-09-12T12:00:00.000Z" }) as SavedView;

describe("portfolio saved views", () => {
  it("filters the canonical sections and project set for an attention view", () => {
    const filtered = applyPortfolioView(model, view("attention"));
    expect(filtered.sections?.needsYou).toHaveLength(1);
    expect(filtered.sections?.running).toHaveLength(0);
    expect(filtered.projects.map((project) => project.id)).toEqual(["p2"]);
  });

  it("uses actual finding and freshness data for security and stale views", () => {
    expect(applyPortfolioView(model, view("security")).projects.map((project) => project.id)).toEqual(["p2"]);
    expect(applyPortfolioView(model, view("stale")).projects.map((project) => project.id)).toEqual(["p2"]);
  });

  it("makes the Pinned view a real per-user project filter", () => {
    const filtered = applyPortfolioView(model, view("pinned"));
    expect(filtered.projects.map((project) => project.id)).toEqual(["p1"]);
    expect(filtered.sections?.running.map((item) => item.projectId)).toEqual(["p1"]);
    expect(filtered.sections?.atRisk.map((item) => item.projectId)).toEqual(["p1"]);
  });

  it("keeps an empty operational lane empty instead of silently showing every project", () => {
    expect(applyPortfolioView(model, view("release-ready")).projects).toEqual([]);
    expect(applyPortfolioView(model, view("needs-deployment")).projects).toEqual([]);
  });

  it("leaves the model unchanged for a custom filter until it has known semantics", () => {
    expect(applyPortfolioView(model, view("custom"))).toBe(model);
  });
});
