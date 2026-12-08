import { getAutonomyProject, getAutonomyState, readAutonomyState, saveAutonomyState } from "../repositories/autonomyRepository.js";
import { createFeatureDelivery, getFeatureDelivery, listFeatureDeliveries, type FeatureDeliveryInput } from "../repositories/featureDeliveryRepository.js";

export const createOrResumeAutonomyDelivery = async (projectId: string, input: FeatureDeliveryInput, actor: string) => {
  const state = await getAutonomyState(projectId);
  const lease = state.activeLease;
  if (!lease || lease.kind !== "implement" || lease.actor !== actor) return createFeatureDelivery(projectId, input, actor);
  const item = state.roadmap?.phases.find((phase) => phase.id === lease.phaseId)?.items.find((entry) => entry.id === lease.itemId);
  if (item?.deliveryId) return getFeatureDelivery(projectId, item.deliveryId);
  // Recover a create that committed before its controller binding/response did.
  const existing = (await listFeatureDeliveries(projectId)).find((delivery) => delivery.title === input.title && delivery.intent === input.intent && !["failed", "merged", "verified", "released"].includes(delivery.spec.status));
  const delivery = existing ?? await createFeatureDelivery(projectId, input, actor);
  const project = await getAutonomyProject(projectId);
  const nextState = readAutonomyState(project, actor);
  if (nextState.activeLease?.token !== lease.token || nextState.activeLease.actor !== actor) throw new Error("AUTO_MODE_LEASE_STALE");
  const phase = nextState.roadmap?.phases.find((entry) => entry.id === nextState.activeLease?.phaseId);
  const boundItem = phase?.items.find((entry) => entry.id === nextState.activeLease?.itemId);
  if (!boundItem) throw new Error("AUTO_MODE_ITEM_NOT_FOUND");
  if (boundItem.deliveryId && boundItem.deliveryId !== delivery.id) throw new Error("AUTO_MODE_DELIVERY_ALREADY_LINKED");
  boundItem.deliveryId = delivery.id;
  await saveAutonomyState(project, nextState, actor);
  return delivery;
};
