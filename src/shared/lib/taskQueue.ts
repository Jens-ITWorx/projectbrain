import type { Project, Task } from "./model";
import type { WorkGraphItem } from "./workGraph";

export const filterTaskQueue = (items: WorkGraphItem[], query: string, readiness: string) => {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const text = [item.task.id, item.task.title, item.task.feature, item.task.priority, item.task.status].join(" ").toLocaleLowerCase();
    return (readiness === "all" || item.readiness === readiness) && words.every((word) => text.includes(word));
  });
};

export const appendProjectTask = (project: Project, featureId: string, task: Task): Project => {
  if (!task.title.trim()) throw new Error("Enter a task title.");
  if (!project.featureGroups.some((group) => group.features.some((feature) => feature.id === featureId))) {
    throw new Error("Select an existing feature.");
  }
  return { ...project, featureGroups: project.featureGroups.map((group) => ({ ...group,
    features: group.features.map((feature) => feature.id === featureId
      ? { ...feature, tasks: [...feature.tasks, { ...task, title: task.title.trim(), feature: feature.name }] }
      : feature),
  })) };
};
