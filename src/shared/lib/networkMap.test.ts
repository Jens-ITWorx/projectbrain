import { describe, expect, it } from "vitest";
import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import { buildNetworkLines, networkHeadline, orderForMap } from "./networkMap";

const project = (id: string) => ({ id, name: id.toUpperCase() });
const plan = (projectId: string, status: string, patch = {}) => ({ projectId, projectName: projectId.toUpperCase(), title: `Werk ${projectId}`, status, total: 1, route: `/projects/${projectId}/initiatives/x`, updatedAt: new Date(Date.now() - 3_600_000).toISOString(), ...patch });
const section = (projectId: string) => ({ id: `x:${projectId}`, title: projectId, summary: "2 open", route: `/projects/${projectId}/attention` });
const controlPlane = (underway: unknown[], sections = {}) => ({
  projects: ["a", "b", "c"].map(project),
  deliveries: { underway },
  sections: { needsYou: [], running: [], recovering: [], stalled: [], ...sections },
}) as unknown as PortfolioControlPlane;

describe("buildNetworkLines", () => {
  it("places each project at the station of its plan", () => {
    const lines = buildNetworkLines(controlPlane([plan("a", "validating"), plan("b", "merged")]));
    expect(lines.map((line) => [line.projectId, line.station, line.tone])).toEqual([["a", 2, "moving"], ["b", 4, "waiting"]]);
  });

  it("keeps failed work at the station where it stopped", () => {
    expect(buildNetworkLines(controlPlane([plan("a", "failed", { stoppedAt: "review" })]))[0]).toMatchObject({ station: 3, tone: "stuck" });
  });

  it("lets the executor add urgency without moving the project", () => {
    expect(buildNetworkLines(controlPlane([plan("a", "executing")], { needsYou: [section("a")] }))).toEqual([expect.objectContaining({ projectId: "a", station: 1, tone: "you", route: "/projects/a/attention" })]);
    expect(buildNetworkLines(controlPlane([plan("a", "failed")], { stalled: [section("a")] }))[0].tone).toBe("stuck");
  });

  it("calls failed work blocked only when nothing recovers it", () => {
    expect(buildNetworkLines(controlPlane([plan("a", "failed")], { recovering: [section("a")] }))[0]).toMatchObject({ tone: "holding", status: "herstelt zelf" });
    expect(buildNetworkLines(controlPlane([plan("a", "failed")], { running: [section("a")] }))[0]).toMatchObject({ tone: "moving", station: 1 });
  });

  it("shows merge, queue and recovery as waiting, never as work in progress", () => {
    const tones = buildNetworkLines(controlPlane([plan("a", "pull_request_open"), plan("b", "approved")], { recovering: [section("c")] }));
    expect(Object.fromEntries(tones.map((line) => [line.projectId, line.tone]))).toEqual({ a: "waiting", b: "waiting", c: "holding" });
  });

  it("shows the executor at Uitvoering when the plan itself only waits", () => {
    expect(buildNetworkLines(controlPlane([plan("a", "pull_request_open")], { running: [section("a")] }))[0]).toMatchObject({ station: 1, tone: "moving" });
  });

  it("marks every project with an open decision, so the map agrees with the headline", () => {
    const data = controlPlane([plan("a", "executing"), plan("b", "executing")]);
    data.projects = data.projects.map((item) => ({ ...item, attentionCount: item.id === "b" ? 2 : 0 }));
    expect(buildNetworkLines(data).map((line) => [line.projectId, line.tone, line.route])).toEqual([["b", "you", "/projects/b/attention"], ["a", "moving", "/projects/a/initiatives/x"]]);
  });

  it("shows projects the executor works on without a plan, and hides projects outside the view", () => {
    expect(buildNetworkLines(controlPlane([plan("hidden", "executing")], { running: [section("c")] })).map((line) => line.projectId)).toEqual(["c"]);
  });

  it("orders urgency first in lists and progress first on the map", () => {
    const lines = buildNetworkLines(controlPlane([plan("a", "merged"), plan("b", "awaiting_approval"), plan("c", "executing")]));
    expect(lines.map((line) => line.projectId)).toEqual(["b", "c", "a"]);
    expect(orderForMap(lines).map((line) => line.projectId)).toEqual(["a", "c", "b"]);
  });

  it("does not call stalled work 'being built' unless the executor reports it running", () => {
    expect(buildNetworkLines(controlPlane([plan("a", "executing")], { stalled: [section("a")] }))[0]).toMatchObject({ tone: "holding", status: "geen voortgang" });
    expect(buildNetworkLines(controlPlane([plan("a", "executing")], { stalled: [section("a")], running: [section("a")] }))[0]).toMatchObject({ tone: "moving" });
  });

  it("stops calling work 'being built' after days without any change", () => {
    const old = new Date(Date.now() - 5 * 86_400_000).toISOString();
    expect(buildNetworkLines(controlPlane([plan("a", "executing", { updatedAt: old })]))[0]).toMatchObject({ tone: "holding", status: "geen recente voortgang" });
    expect(buildNetworkLines(controlPlane([plan("a", "executing", { updatedAt: old })], { running: [section("a")] }))[0].tone).toBe("moving");
  });

  it("accepts a backend that does not send projects under way yet", () => {
    expect(buildNetworkLines({ ...controlPlane([]), deliveries: {} } as unknown as PortfolioControlPlane)).toEqual([]);
  });
});

describe("networkHeadline", () => {
  it.each([[7, 1, "Zeven projecten zijn onderweg, één ding wacht op jou"], [1, 0, "Eén project is onderweg"], [0, 2, "Alle projecten zijn in rust, twee dingen wachten op jou"], [23, 0, "23 projecten zijn onderweg"]])("%i onderweg, %i open", (underway, open, text) => expect(networkHeadline(underway, open)).toBe(text));
});

describe("networkHeadline with halted work", () => {
  it("counts halted work apart from work underway", () => {
    expect(networkHeadline(23, 0, 3)).toBe("23 projecten zijn onderweg, drie zijn vastgelopen");
    expect(networkHeadline(0, 0, 1)).toBe("Niets is onderweg, één is vastgelopen");
  });

  it("names work without progress apart from work underway", () => {
    expect(networkHeadline(18, 0, 3, 5)).toBe("18 projecten zijn onderweg, vijf staan stil, drie zijn vastgelopen");
    expect(networkHeadline(0, 1, 0, 1)).toBe("Niets is onderweg, één staat stil, één ding wacht op jou");
  });
});
