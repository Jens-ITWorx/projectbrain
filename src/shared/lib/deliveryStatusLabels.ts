import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

/** Dutch labels for the raw delivery statuses, used in inspectors next to counts. */
export const deliveryStatusLabels: Record<FeatureDelivery["spec"]["status"], string> = {
  draft: "Concept",
  awaiting_approval: "Wacht op goedkeuring",
  approved: "Goedgekeurd",
  executing: "In uitvoering",
  validating: "Wordt gevalideerd",
  pull_request_open: "Pull request open",
  merged: "Gemerged",
  verified: "Geverifieerd",
  released: "Uitgebracht",
  blocked: "Geblokkeerd",
  failed: "Mislukt",
  cancelled: "Geannuleerd",
  superseded: "Vervangen",
};
