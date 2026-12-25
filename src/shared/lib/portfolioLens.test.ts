import { describe, expect, it } from "vitest";
import { classifyProjectLens, countByLens, matchesLens, portfolioTone } from "./portfolioLens";

const item = (humanAttention: boolean, working: boolean, tone: string, waiting = false) => ({ operatingState: { humanAttention, working, waiting, tone } });

describe("portfolio lens partition", () => {
  const items = [
    item(true, false, "blocked"),
    item(false, false, "blocked"),
    item(false, true, "active"),
    item(false, false, "ready"),
    item(false, false, "watch"),
    item(false, false, "active", true),
  ];

  it("classifies every project into exactly one lens", () => {
    expect(items.map(classifyProjectLens)).toEqual(["attention", "blocked", "working", "ready", "ready", "waiting"]);
  });

  it("keeps lens counts consistent with the filtered list and the total", () => {
    const counts = countByLens(items);
    expect(counts.attention + counts.blocked + counts.working + counts.waiting + counts.ready).toBe(counts.all);
    for (const lens of ["all", "attention", "blocked", "working", "waiting", "ready"] as const) {
      expect(items.filter((entry) => matchesLens(entry, lens)).length).toBe(counts[lens]);
    }
  });

  it("derives the ambient tone from the same counts", () => {
    expect(portfolioTone(countByLens(items))).toBe("attention");
    expect(portfolioTone(countByLens([item(false, true, "active")]))).toBe("running");
    expect(portfolioTone(countByLens([item(false, false, "blocked")]))).toBe("fault");
    expect(portfolioTone(countByLens([item(false, false, "active", true)]))).toBe("waiting");
    expect(portfolioTone(countByLens([]))).toBe("idle");
  });
});
