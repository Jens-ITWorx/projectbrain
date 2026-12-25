import { describe, expect, it } from "vitest";
import { getUnlistedNavigationItems } from "./navigation";
import { isLabRoute, projectRoutePath } from "./routeRegistry";

describe("routes that are switched off in real mode", () => {
  it("recognises local modules with and without query or detail", () => {
    for (const path of ["/projects/a/browser-bridge", "/projects/a/checks?focus=x", "/projects/a/snapshots/s-1"]) expect(isLabRoute(path)).toBe(true);
    for (const path of ["/projects/a/overview", "/projects/checks/overview", projectRoutePath("a", "activity"), "/portfolio"]) expect(isLabRoute(path)).toBe(false);
  });

  it("makes pages without a menu entry findable once", () => {
    const items = getUnlistedNavigationItems("a");
    expect(items.length).toBeGreaterThan(0);
    expect(new Set(items.map((item) => item.label)).size).toBe(items.length);
    expect(getUnlistedNavigationItems(undefined)).toEqual([]);
  });
});
