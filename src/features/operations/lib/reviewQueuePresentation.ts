import type { RuntimeReviewItem } from "./operationRuntime";
import type { ReviewDecisionReceiptAction } from "@/shared/lib/reviewDecisionReceipt";

export const reviewActions: ReviewDecisionReceiptAction[] = ["Accept", "Edit", "Reject", "Merge", "Convert"];

export const isSmokeReviewItem = (item: RuntimeReviewItem) => {
  const haystack = [item.id, item.title, item.description, item.source, item.type].join(" ").toLowerCase();

  return haystack.includes("smoke") || haystack.includes("p5 ") || haystack.includes("p7 ") || haystack.includes("validate p7");
};

export const getReviewImpact = (item: RuntimeReviewItem | undefined) => {
  if (!item) return [];
  const base = ["Record the reviewer decision in the project audit trail."];
  if (item.type.includes("feature")) base.unshift("Create or update feature scope after approval.");
  if (item.type.includes("documentation")) base.unshift("Update project documentation only after review.");
  if (item.type.includes("task")) base.unshift("Create an executable task candidate for the next implementation slice.");
  if (item.type.includes("initiative")) base.unshift("Move roadmap intent toward planned execution.");
  if ((item as RuntimeReviewItem & { blueprint?: unknown }).blueprint) base.push("Sync the decision back to the linked Blueprint node.");
  if (item.source === "initiative_center") base.push("Accepted items can materialize initiative-linked Feature Map scope.");
  return base.slice(0, 5);
};
