import type {
  CaptureItemDto,
  ReviewMutationResponseDto,
  ReviewQueueConvertTarget,
  ReviewQueueItemDto,
  ReviewQueueListFilters,
  UpdateReviewQueueItemRequestDto,
} from "../types/api.js";

let reviewItemCounter = 3;

export const reviewQueueFixtures: ReviewQueueItemDto[] = [
  {
    id: "rq-wide-01",
    projectId: "widefrog",
    type: "feature",
    title: "Capture Center routes intake into Review Queue",
    description:
      "Create a central intake surface that classifies notes, build summaries, AI output and errors before they can change project truth.",
    priority: "important",
    status: "pending",
    source: "scope update",
    confidence: 89,
    evidenceStrength: "medium",
    verificationState: "needs evidence",
    suggestedAction:
      "Accept as planned backend mock scope and keep project truth review-gated.",
    createdAt: "2026-06-05T21:20:00Z",
    updatedAt: "2026-06-05T21:20:00Z",
  },
  {
    id: "rq-wide-02",
    projectId: "widefrog",
    type: "architecture_conflict",
    title: "Prompts must remain downstream from Context Packs",
    description:
      "The model needs structured Codex task exports while preserving context packs as the upstream source.",
    priority: "normal",
    status: "pending",
    source: "product constitution",
    confidence: 82,
    evidenceStrength: "strong",
    verificationState: "unverified",
    suggestedAction:
      "Convert prompt-builder planning into Codex task planning without real Codex integration.",
    createdAt: "2026-06-05T21:24:00Z",
    updatedAt: "2026-06-05T21:24:00Z",
  },
];

export const listReviewItemsForProject = (
  projectId: string,
): ReviewQueueItemDto[] =>
  reviewQueueFixtures.filter((item) => item.projectId === projectId);

export const findReviewItem = (
  projectId: string,
  reviewItemId: string,
): ReviewQueueItemDto | undefined =>
  reviewQueueFixtures.find(
    (item) => item.projectId === projectId && item.id === reviewItemId,
  );

export const applyReviewQueueFilters = (
  items: ReviewQueueItemDto[],
  filters: ReviewQueueListFilters,
): ReviewQueueItemDto[] =>
  items.filter((item) => {
    if (filters.priority?.length && !filters.priority.includes(item.priority)) {
      return false;
    }
    if (filters.type?.length && !filters.type.includes(item.type)) return false;
    if (filters.status?.length && !filters.status.includes(item.status)) {
      return false;
    }
    if (filters.source?.length && !filters.source.includes(item.source)) {
      return false;
    }
    if (filters.confidence !== undefined && item.confidence !== filters.confidence) {
      return false;
    }
    if (
      filters.evidenceStrength?.length &&
      !filters.evidenceStrength.includes(item.evidenceStrength)
    ) {
      return false;
    }
    if (
      filters.verificationState?.length &&
      !filters.verificationState.includes(item.verificationState)
    ) {
      return false;
    }

    return true;
  });

export const updateReviewItem = (
  projectId: string,
  reviewItemId: string,
  body: UpdateReviewQueueItemRequestDto,
): ReviewQueueItemDto | undefined | "REVIEW_ALREADY_DECIDED" => {
  const item = findReviewItem(projectId, reviewItemId);
  if (!item) return undefined;
  if (item.status !== "pending") return "REVIEW_ALREADY_DECIDED";

  if (body.title !== undefined) item.title = body.title.trim();
  if (body.description !== undefined) item.description = body.description.trim();
  if (body.priority !== undefined) item.priority = body.priority;
  if (body.notes !== undefined) item.notes = body.notes.trim();
  item.updatedAt = new Date().toISOString();
  return item;
};

export const createReviewItemFromCapture = (
  captureItem: CaptureItemDto,
): ReviewQueueItemDto => {
  const createdAt = new Date().toISOString();
  const item: ReviewQueueItemDto = {
    id: `rq-${captureItem.projectId}-${reviewItemCounter++}`,
    projectId: captureItem.projectId,
    type: toReviewType(captureItem.classificationType ?? "knowledge"),
    title: captureItem.title,
    description: captureItem.content,
    priority: captureItem.confidence && captureItem.confidence >= 90 ? "important" : "normal",
    status: "pending",
    source: captureItem.source,
    confidence: captureItem.confidence ?? 72,
    evidenceStrength: captureItem.evidenceStrength ?? "weak",
    verificationState: "needs evidence",
    suggestedAction:
      captureItem.suggestedAction ?? "Review captured item before project truth changes.",
    createdAt,
    updatedAt: createdAt,
  };

  reviewQueueFixtures.push(item);
  return item;
};

export const createReviewPreviewFromAIAction = (
  projectId: string,
  source: string,
  title: string,
  description: string,
): ReviewQueueItemDto => {
  const createdAt = new Date().toISOString();
  return {
    id: `rq-preview-${projectId}-${reviewItemCounter++}`,
    projectId,
    type: "feature",
    title,
    description,
    priority: "normal",
    status: "pending",
    source,
    confidence: 74,
    evidenceStrength: "weak",
    verificationState: "unverified",
    suggestedAction: "Preview only: route to Review Queue before accepting truth.",
    createdAt,
    updatedAt: createdAt,
  };
};

export const applyReviewAction = (
  projectId: string,
  reviewItemId: string,
  action: "accept" | "reject",
  notes?: string,
): ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED" => {
  const item = findReviewItem(projectId, reviewItemId);
  if (!item) return undefined;
  if (item.status !== "pending") return "REVIEW_ALREADY_DECIDED";

  item.status = action === "accept" ? "accepted" : "rejected";
  item.notes = notes;
  item.updatedAt = new Date().toISOString();

  return {
    success: true,
    message: `Review item '${reviewItemId}' ${item.status}.`,
    updatedEntityId: reviewItemId,
    affectedEntities: [reviewItemId],
  };
};

export const mergeReviewItem = (
  projectId: string,
  reviewItemId: string,
  targetEntityId: string,
  notes?: string,
): ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED" => {
  const item = findReviewItem(projectId, reviewItemId);
  if (!item) return undefined;
  if (item.status !== "pending") return "REVIEW_ALREADY_DECIDED";

  item.status = "merged";
  item.targetEntityId = targetEntityId;
  item.notes = notes;
  item.updatedAt = new Date().toISOString();

  return {
    success: true,
    message: `Review item '${reviewItemId}' merged into '${targetEntityId}'.`,
    updatedEntityId: reviewItemId,
    affectedEntities: [reviewItemId, targetEntityId],
  };
};

export const convertReviewItem = (
  projectId: string,
  reviewItemId: string,
  target: ReviewQueueConvertTarget,
  notes?: string,
): ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED" => {
  const item = findReviewItem(projectId, reviewItemId);
  if (!item) return undefined;
  if (item.status !== "pending") return "REVIEW_ALREADY_DECIDED";

  const createdEntityId = `${target}-${projectId}-${reviewItemCounter++}`;
  item.status = "converted";
  item.convertedTarget = target;
  item.createdEntityId = createdEntityId;
  item.notes = notes;
  item.updatedAt = new Date().toISOString();

  return {
    success: true,
    message: `Review item '${reviewItemId}' converted to ${target}.`,
    updatedEntityId: reviewItemId,
    createdEntityId,
    affectedEntities: [reviewItemId, createdEntityId],
  };
};

const toReviewType = (
  classificationType: NonNullable<CaptureItemDto["classificationType"]>,
): ReviewQueueItemDto["type"] => {
  if (classificationType === "documentation_update") return "documentation_update";
  if (classificationType === "open_question") return "open_question";
  if (classificationType === "memory_rule") return "memory_rule";
  return classificationType;
};
