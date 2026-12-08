import { describe, expect, it } from "vitest";
import type { Task } from "./model";
import { analyzeWorkGraph } from "./workGraph";

const task = (id: string, overrides: Partial<Task> = {}): Task => ({
  id,
  title: id,
  priority: "Medium",
  status: "Todo",
  dueDate: "",
  feature: "feature-1",
  ...overrides,
});

describe("analyzeWorkGraph", () => {
  it("detects every member of overlapping dependency cycles", () => {
    const graph = analyzeWorkGraph([
      task("a", { blockedBy: ["b", "c"] }),
      task("b", { blockedBy: ["a"] }),
      task("c", { blockedBy: ["b"] }),
    ]);
    expect(graph.items.map((item) => item.readiness)).toEqual(["invalid", "invalid", "invalid"]);
  });

  it("never releases work with ambiguous dependencies and reports missing edges globally", () => {
    const graph = analyzeWorkGraph([
      task("duplicate"), task("duplicate", { status: "Done" }),
      task("dependent", { blockedBy: ["duplicate"] }),
      task("missing", { blockedBy: ["absent"] }),
    ]);
    expect(graph.ready).toEqual([]);
    expect(graph.diagnostics).toContain("Missing blocker: absent");
    expect(graph.diagnostics).toContain("Ambiguous blocker: duplicate");
  });

  it("returns only unblocked work and orders it by priority", () => {
    const graph = analyzeWorkGraph([
      task("done", { status: "Done" }),
      task("blocked", { blockedBy: ["open"] }),
      task("open"),
      task("critical", { priority: "Critical", blockedBy: ["done"] }),
    ]);

    expect(graph.ready.map((item) => item.id)).toEqual(["critical", "open"]);
    expect(graph.items.find((item) => item.task.id === "blocked")?.readiness).toBe("blocked");
  });

  it("marks missing blockers and dependency cycles invalid", () => {
    const graph = analyzeWorkGraph([
      task("a", { blockedBy: ["b"] }),
      task("b", { blockedBy: ["a"] }),
      task("missing", { blockedBy: ["not-there"] }),
    ]);

    expect(graph.ready).toEqual([]);
    expect(graph.items.every((item) => item.readiness === "invalid")).toBe(true);
    expect(graph.items.find((item) => item.task.id === "missing")?.diagnostics).toContain("Missing blocker: not-there");
  });

  it("treats in-progress work as claimed instead of ready", () => {
    const graph = analyzeWorkGraph([task("claimed", { status: "In Progress", assignee: "agent-1" })]);
    expect(graph.ready).toEqual([]);
    expect(graph.items[0]?.readiness).toBe("claimed");
  });
});
