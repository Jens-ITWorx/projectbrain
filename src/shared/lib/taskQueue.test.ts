import { describe, expect, it } from "vitest";
import type { Project, Task } from "./model";
import { analyzeWorkGraph } from "./workGraph";
import { appendProjectTask, filterTaskQueue } from "./taskQueue";

const task: Task = { id: "t1", title: "Fix login", feature: "Account", priority: "High", status: "Todo", dueDate: "" };
const project = { featureGroups: [{ id: "g", features: [{ id: "f", name: "Account", tasks: [] }] }] } as unknown as Project;
describe("task queue", () => {
  it("matches multiple words across fields regardless of case", () => {
    expect(filterTaskQueue(analyzeWorkGraph([task]).items, " HIGH login ", "all")).toHaveLength(1);
    expect(filterTaskQueue(analyzeWorkGraph([task]).items, "absent", "all")).toHaveLength(0);
  });
  it("filters readiness without removing dependency evidence", () => {
    const items = analyzeWorkGraph([task, { ...task, id: "t2", title: "Deploy", blockedBy: [task.id] }]).items;
    expect(filterTaskQueue(items, "Deploy", "blocked").map((item) => item.task.id)).toEqual(["t2"]);
    expect(filterTaskQueue(items, "Deploy", "ready")).toEqual([]);
  });
  it("adds only to the selected feature without mutating the source", () => {
    const result = appendProjectTask(project, "f", { ...task, title: "  Fix login  " });
    expect(result.featureGroups[0].features[0].tasks[0]).toEqual(task);
    expect(project.featureGroups[0].features[0].tasks).toEqual([]);
  });
  it("rejects blank titles and missing features", () => {
    expect(() => appendProjectTask(project, "f", { ...task, title: "  " })).toThrow("title");
    expect(() => appendProjectTask(project, "missing", task)).toThrow("feature");
  });
});
