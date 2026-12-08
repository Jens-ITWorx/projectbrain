import type {
  CaptureClassificationDto,
  CaptureItemDto,
  CaptureItemListFilters,
  CreateCaptureItemRequestDto,
} from "../types/api.js";

let captureCounter = 3;

export const captureFixtures: CaptureItemDto[] = [
  {
    id: "cap-wide-01",
    projectId: "widefrog",
    type: "codex_output",
    title: "Codex scope note: AI operating system",
    content:
      "ProjectBrain should capture notes, route AI output through review, and export structured Codex tasks.",
    source: "codex",
    status: "in_review",
    classificationType: "documentation_update",
    confidence: 88,
    evidenceStrength: "medium",
    suggestedAction: "Send to review as documentation update.",
    createdAt: "2026-06-05T21:10:00Z",
    updatedAt: "2026-06-05T21:20:00Z",
    linkedReviewItemId: "rq-wide-01",
  },
  {
    id: "cap-wide-02",
    projectId: "widefrog",
    type: "note",
    title: "Unraid deployment constraint",
    content:
      "The product must remain self-hosted and not require cloud services or paid API calls.",
    source: "manual",
    status: "classified",
    classificationType: "memory_rule",
    confidence: 92,
    evidenceStrength: "strong",
    suggestedAction: "Review as do-not-break memory rule.",
    createdAt: "2026-06-05T21:12:00Z",
    updatedAt: "2026-06-05T21:18:00Z",
  },
];

export const listCaptureItemsForProject = (projectId: string): CaptureItemDto[] =>
  captureFixtures.filter((item) => item.projectId === projectId);

export const findCaptureItem = (
  projectId: string,
  captureItemId: string,
): CaptureItemDto | undefined =>
  captureFixtures.find(
    (item) => item.projectId === projectId && item.id === captureItemId,
  );

export const applyCaptureFilters = (
  items: CaptureItemDto[],
  filters: CaptureItemListFilters,
): CaptureItemDto[] =>
  items.filter((item) => {
    if (filters.status?.length && !filters.status.includes(item.status)) {
      return false;
    }
    if (filters.type?.length && !filters.type.includes(item.type)) return false;
    if (filters.source?.length && !filters.source.includes(item.source)) {
      return false;
    }
    if (filters.confidence !== undefined && item.confidence !== filters.confidence) {
      return false;
    }
    if (
      filters.classificationType?.length &&
      (!item.classificationType ||
        !filters.classificationType.includes(item.classificationType))
    ) {
      return false;
    }

    return true;
  });

export const createCaptureItem = (
  projectId: string,
  body: CreateCaptureItemRequestDto,
): CaptureItemDto => {
  const createdAt = new Date().toISOString();
  const title = body.content.trim().slice(0, 64);
  const item: CaptureItemDto = {
    id: `cap-${projectId}-${captureCounter++}`,
    projectId,
    type: body.type,
    title: title || "Captured item",
    content: body.content.trim(),
    source: body.source?.trim() || "manual",
    status: "captured",
    createdAt,
    updatedAt: createdAt,
  };

  captureFixtures.push(item);
  return item;
};

export const classifyCaptureItem = (
  projectId: string,
  captureItemId: string,
): CaptureClassificationDto | undefined | "CAPTURE_ALREADY_IN_REVIEW" => {
  const item = findCaptureItem(projectId, captureItemId);
  if (!item) return undefined;
  if (item.status === "in_review") return "CAPTURE_ALREADY_IN_REVIEW";

  const classification = classifyContent(item);
  item.status = "classified";
  item.classificationType = classification.classificationType;
  item.confidence = classification.confidence;
  item.evidenceStrength = classification.evidenceStrength;
  item.suggestedAction = classification.suggestedAction;
  item.updatedAt = new Date().toISOString();

  return {
    captureItemId,
    ...classification,
  };
};

export const markCaptureItemInReview = (
  projectId: string,
  captureItemId: string,
  reviewItemId: string,
): CaptureItemDto | undefined => {
  const item = findCaptureItem(projectId, captureItemId);
  if (!item) return undefined;

  item.status = "in_review";
  item.linkedReviewItemId = reviewItemId;
  item.updatedAt = new Date().toISOString();
  return item;
};

const classifyContent = (
  item: CaptureItemDto,
): Omit<CaptureClassificationDto, "captureItemId"> => {
  const text = `${item.type} ${item.content}`.toLowerCase();
  if (text.includes("bug") || text.includes("error")) {
    return {
      classificationType: "bug",
      confidence: 86,
      evidenceStrength: "medium",
      suggestedAction: "Send to review as bug candidate.",
    };
  }
  if (text.includes("decision")) {
    return {
      classificationType: "decision",
      confidence: 82,
      evidenceStrength: "medium",
      suggestedAction: "Send to review as decision candidate.",
    };
  }
  if (text.includes("rule") || text.includes("must") || text.includes("do not")) {
    return {
      classificationType: "memory_rule",
      confidence: 90,
      evidenceStrength: "strong",
      suggestedAction: "Send to review as memory rule.",
    };
  }
  if (text.includes("docs") || text.includes("documentation")) {
    return {
      classificationType: "documentation_update",
      confidence: 78,
      evidenceStrength: "weak",
      suggestedAction: "Send to review as documentation update.",
    };
  }

  return {
    classificationType: "knowledge",
    confidence: 72,
    evidenceStrength: "weak",
    suggestedAction: "Send to review as knowledge item.",
  };
};
