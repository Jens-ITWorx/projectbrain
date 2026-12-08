import type { AutonomyRoadmapItem, AutonomyState } from "../repositories/autonomyTypes.js";

const isManuallyReorderableItem = (item: AutonomyRoadmapItem) =>
  item.status === "pending" && item.scope !== "future" && item.scope !== "stretch";

export const nextManualOrderForAutonomyState = (state: AutonomyState): number | undefined => {
  const orders = state.roadmap?.phases
    .flatMap((phase) => phase.items)
    .flatMap((item) => typeof item.manualOrder === "number" ? [item.manualOrder] : []) ?? [];
  return orders.length ? Math.max(...orders) + 1 : undefined;
};

export const applyAutonomyQueueOrder = (current: AutonomyState, orderedItemIds: string[]): AutonomyState => {
  if (!current.roadmap) throw new Error("AUTO_MODE_ROADMAP_REQUIRED");
  const next = structuredClone(current) as AutonomyState;
  const roadmap = next.roadmap;
  if (!roadmap) throw new Error("AUTO_MODE_ROADMAP_REQUIRED");
  const reorderable = roadmap.phases.flatMap((phase) => phase.items).filter(isManuallyReorderableItem);
  const expectedIds = new Set(reorderable.map((item) => item.id));
  const requestedIds = new Set(orderedItemIds);
  if (orderedItemIds.length !== reorderable.length || requestedIds.size !== orderedItemIds.length
    || requestedIds.size !== expectedIds.size || orderedItemIds.some((id) => !expectedIds.has(id))) {
    throw new Error("AUTO_MODE_QUEUE_CHANGED");
  }
  const positionById = new Map(orderedItemIds.map((id, index) => [id, index]));
  for (const phase of roadmap.phases) {
    for (const item of phase.items) {
      if (isManuallyReorderableItem(item)) item.manualOrder = positionById.get(item.id);
      else delete item.manualOrder;
    }
  }
  return next;
};

export const clearAutonomyQueueOrder = (current: AutonomyState): AutonomyState => {
  if (!current.roadmap) throw new Error("AUTO_MODE_ROADMAP_REQUIRED");
  const next = structuredClone(current) as AutonomyState;
  const roadmap = next.roadmap;
  if (!roadmap) throw new Error("AUTO_MODE_ROADMAP_REQUIRED");
  for (const phase of roadmap.phases) for (const item of phase.items) delete item.manualOrder;
  return next;
};
