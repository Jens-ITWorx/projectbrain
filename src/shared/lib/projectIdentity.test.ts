import { describe, expect, it } from "vitest";
import { markPoints, projectSign } from "./projectIdentity";

describe("projectSign", () => {
  it("is stable for the same project", () => expect(projectSign("widefrog")).toEqual(projectSign("widefrog")));

  it("always draws one connected route of four connections", () => {
    for (let index = 0; index < 200; index += 1) {
      const { edges } = projectSign(`project-${index}`);
      expect(edges).toHaveLength(4);
      const reached = new Set(edges[0]);
      for (const [from, to] of edges.slice(1)) {
        expect(reached.has(from) || reached.has(to)).toBe(true);
        reached.add(from); reached.add(to);
      }
      expect(Math.max(...reached)).toBeLessThan(markPoints.length);
    }
  });

  it("spreads a large portfolio over many different signs", () => {
    const signs = new Set(Array.from({ length: 110 }, (_, index) => { const sign = projectSign(`repo-${index}`); return `${sign.color}${sign.edges.map((edge) => edge.join("")).sort().join()}`; }));
    expect(signs.size).toBeGreaterThan(80);
  });
});
