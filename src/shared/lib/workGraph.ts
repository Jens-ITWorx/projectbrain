import type { Task } from "./model";

export type WorkReadiness = "ready" | "claimed" | "blocked" | "done" | "invalid";

export interface WorkGraphItem {
  task: Task;
  readiness: WorkReadiness;
  unresolvedBlockers: string[];
  diagnostics: string[];
}

export interface WorkGraph {
  items: WorkGraphItem[];
  ready: Task[];
  diagnostics: string[];
}

const priorityOrder: Record<Task["priority"], number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

const detectCycles = (tasks: Task[]): Set<string> => {
  const taskIds = new Set(tasks.map((task) => task.id));
  const dependencies = new Map(tasks.map((task) => [task.id, (task.blockedBy ?? []).filter((id) => taskIds.has(id))]));
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cyclic = new Set<string>();

  const visit = (id: string) => {
    const index = indices.size;
    indices.set(id, index);
    lowLinks.set(id, index);
    stack.push(id);
    onStack.add(id);
    for (const dependencyId of dependencies.get(id) ?? []) {
      if (!indices.has(dependencyId)) {
        visit(dependencyId);
        lowLinks.set(id, Math.min(lowLinks.get(id)!, lowLinks.get(dependencyId)!));
      } else if (onStack.has(dependencyId)) {
        lowLinks.set(id, Math.min(lowLinks.get(id)!, indices.get(dependencyId)!));
      }
    }
    if (lowLinks.get(id) !== index) return;
    const component: string[] = [];
    let member: string;
    do {
      member = stack.pop()!;
      onStack.delete(member);
      component.push(member);
    } while (member !== id);
    if (component.length > 1 || dependencies.get(id)?.includes(id)) {
      component.forEach((cycleId) => cyclic.add(cycleId));
    }
  };

  tasks.forEach((task) => { if (!indices.has(task.id)) visit(task.id); });
  return cyclic;
};

export const analyzeWorkGraph = (tasks: Task[]): WorkGraph => {
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  tasks.forEach((task) => (seen.has(task.id) ? duplicates.add(task.id) : seen.add(task.id)));
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const cyclic = detectCycles(tasks);

  const items = tasks.map((task): WorkGraphItem => {
    const missing = (task.blockedBy ?? []).filter((id) => !byId.has(id));
    const unresolved = (task.blockedBy ?? []).filter((id) => byId.get(id)?.status !== "Done");
    const itemDiagnostics = [
      ...missing.map((id) => `Missing blocker: ${id}`),
      ...(task.blockedBy ?? []).filter((id) => duplicates.has(id)).map((id) => `Ambiguous blocker: ${id}`),
      ...(duplicates.has(task.id) ? [`Duplicate task id: ${task.id}`] : []),
      ...(cyclic.has(task.id) ? [`Dependency cycle includes: ${task.id}`] : []),
    ];

    const readiness: WorkReadiness = itemDiagnostics.length
      ? "invalid"
      : task.status === "Done"
        ? "done"
        : task.status === "In Progress"
          ? "claimed"
          : unresolved.length
            ? "blocked"
            : "ready";

    return { task, readiness, unresolvedBlockers: unresolved, diagnostics: itemDiagnostics };
  });

  const ready = items
    .filter((item) => item.readiness === "ready")
    .map((item) => item.task)
    .sort((left, right) => priorityOrder[left.priority] - priorityOrder[right.priority] || left.title.localeCompare(right.title) || left.id.localeCompare(right.id));

  const diagnostics = [...new Set(items.flatMap((item) => item.diagnostics))];
  return { items, ready, diagnostics };
};
