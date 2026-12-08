import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

export const isProvenProjectResult = (delivery: FeatureDelivery) =>
  delivery.spec.status === "verified" || delivery.spec.status === "released";

export const isAwaitingResultVerification = (delivery: FeatureDelivery) =>
  delivery.spec.status === "merged";

const updatedAt = (delivery: FeatureDelivery) => {
  const parsed = Date.parse(delivery.updatedAt || delivery.spec.updatedAt);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const sortNewestDeliveryFirst = (left: FeatureDelivery, right: FeatureDelivery) =>
  updatedAt(right) - updatedAt(left) || left.id.localeCompare(right.id);
