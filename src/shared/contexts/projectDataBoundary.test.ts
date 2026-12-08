import { describe, expect, it, vi } from "vitest";
import { initialLocalState, selectProjectsForMode } from "./projectDataBoundary";

describe("project data mode boundary", () => {
  it("never reads local persistence when real mode is active", () => {
    const readLocal = vi.fn(() => [{ id: "local" }]);
    expect(initialLocalState(true, readLocal)).toEqual([]);
    expect(readLocal).not.toHaveBeenCalled();
  });

  it("never falls back to fixture or local projects while real data loads or fails", () => {
    expect(selectProjectsForMode(true, [], [{ id: "local" }], [{ id: "fixture" }])).toEqual([]);
    expect(selectProjectsForMode(true, [{ id: "database" }], [{ id: "local" }], [{ id: "fixture" }])).toEqual([{ id: "database" }]);
  });

  it("retains local overlay behavior only in development mock mode", () => {
    expect(selectProjectsForMode(false, [], [{ id: "fixture", name: "edited" }, { id: "new" }], [{ id: "fixture", name: "seed" }])).toEqual([{ id: "fixture", name: "edited" }, { id: "new" }]);
  });
});
