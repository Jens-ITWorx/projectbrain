import type { Prisma } from "@prisma/client";
import { ApprovalState, EntityType, EvidenceStrength, ReviewStatus, VerificationState } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import type {
  CaptureItemDto,
  ReviewMutationResponseDto,
  ReviewQueueConvertTarget,
  ReviewQueueItemDto,
  ReviewQueueListFilters,
  ReviewQueuePriority,
  ReviewQueueStatus,
  UpdateReviewQueueItemRequestDto,
} from "../types/api.js";
import { reviewRequiresHumanAttention } from "./reviewAttentionPolicy.js";

type ReviewRecord = Prisma.ReviewQueueItemGetPayload<Record<string, never>>;
type ProjectRecord = { id: string; slug: string };

const findProjectRecord = (projectIdOrSlug: string): Promise<ProjectRecord | null> =>
  prisma.project.findFirst({
    where: {
      deletedAt: null,
      OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }],
    },
    select: { id: true, slug: true },
  });

const mapEvidenceStrength = (value: string): EvidenceStrength => {
  if (value === "verified") return EvidenceStrength.verified;
  if (value === "strong") return EvidenceStrength.strong;
  if (value === "medium") return EvidenceStrength.medium;
  return EvidenceStrength.weak;
};

const mapVerificationState = (value: string): VerificationState => {
  if (value === "verified") return VerificationState.verified;
  if (value === "blocked") return VerificationState.blocked;
  if (value === "needs evidence") return VerificationState.needs_evidence;
  return VerificationState.unverified;
};

const mapReviewStatus = (value: ReviewQueueStatus): ReviewStatus => {
  if (value === "accepted") return ReviewStatus.accepted;
  if (value === "rejected") return ReviewStatus.rejected;
  if (value === "merged") return ReviewStatus.merged;
  if (value === "converted") return ReviewStatus.converted;
  return ReviewStatus.pending;
};

const toReviewStatus = (value: ReviewStatus): ReviewQueueStatus => {
  if (value === ReviewStatus.accepted) return "accepted";
  if (value === ReviewStatus.rejected) return "rejected";
  if (value === ReviewStatus.merged) return "merged";
  if (value === ReviewStatus.converted) return "converted";
  return "pending";
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const toStringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const toBlueprintReviewMetadata = (record: ReviewRecord): ReviewQueueItemDto["blueprint"] | undefined => {
  const payload = isRecord(record.payloadJson) ? record.payloadJson : {};
  const provenance = isRecord(record.provenanceJson) ? record.provenanceJson : {};
  const contextSelection = isRecord(payload.contextSelection) ? payload.contextSelection : {};
  const graphId = typeof payload.graphId === "string" ? payload.graphId : typeof provenance.graphId === "string" ? provenance.graphId : undefined;
  const nodeId = typeof payload.nodeId === "string" ? payload.nodeId : typeof provenance.nodeId === "string" ? provenance.nodeId : undefined;
  if (!graphId && !nodeId && record.source !== "blueprint_engine_v52") return undefined;
  return {
    graphId,
    nodeId,
    outputPath: typeof payload.outputPath === "string" ? payload.outputPath : undefined,
    contextPackId: typeof contextSelection.primaryContextPackId === "string" ? contextSelection.primaryContextPackId : undefined,
    selectedContextPackIds: toStringArray(contextSelection.selectedContextPackIds),
  };
};

const toReviewDto = (record: ReviewRecord, projectSlug: string): ReviewQueueItemDto & { attentionRequired: boolean; sourceType: string } => ({
  id: record.slug ?? record.readableId ?? record.id,
  projectId: projectSlug,
  type: record.type as ReviewQueueItemDto["type"],
  title: record.title,
  description: record.description,
  priority: record.priority as ReviewQueuePriority,
  status: toReviewStatus(record.status),
  source: record.source,
  confidence: record.confidence,
  evidenceStrength: record.evidenceStrength,
  verificationState:
    record.verificationState === VerificationState.needs_evidence
      ? "needs evidence"
      : (record.verificationState as ReviewQueueItemDto["verificationState"]),
  suggestedAction: record.suggestedAction,
  attentionRequired: reviewRequiresHumanAttention(record),
  sourceType: record.sourceType,
  ...(record.notes ? { notes: record.notes } : {}),
  ...(record.targetEntityId ? { targetEntityId: record.targetEntityId } : {}),
  ...(isRecord(record.payloadJson) && typeof record.payloadJson.convertedTarget === "string"
    ? { convertedTarget: record.payloadJson.convertedTarget as ReviewQueueConvertTarget }
    : {}),
  ...(record.createdEntityId ? { createdEntityId: record.createdEntityId } : {}),
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
  ...(toBlueprintReviewMetadata(record) ? { blueprint: toBlueprintReviewMetadata(record) } : {}),
});

const toWhere = (
  projectId: string,
  filters: ReviewQueueListFilters = {},
): Prisma.ReviewQueueItemWhereInput => ({
  projectId,
  deletedAt: null,
  ...(filters.priority?.length ? { priority: { in: filters.priority } } : {}),
  ...(filters.type?.length ? { type: { in: filters.type } } : {}),
  ...(filters.status?.length
    ? { status: { in: filters.status.map(mapReviewStatus) } }
    : {}),
  ...(filters.source?.length ? { source: { in: filters.source } } : {}),
  ...(filters.confidence !== undefined ? { confidence: filters.confidence } : {}),
  ...(filters.evidenceStrength?.length
    ? { evidenceStrength: { in: filters.evidenceStrength.map(mapEvidenceStrength) } }
    : {}),
  ...(filters.verificationState?.length
    ? { verificationState: { in: filters.verificationState.map(mapVerificationState) } }
    : {}),
});

export const listReviewItemsFromDatabase = async (
  projectIdOrSlug: string,
  filters: ReviewQueueListFilters,
  options: { page: number; pageSize: number; cursor?: string; sort?: string },
) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;

  const where = toWhere(project.id, filters);
  const total = await prisma.reviewQueueItem.count({ where });
  const records = await prisma.reviewQueueItem.findMany({
    where,
    orderBy: { createdAt: options.sort?.endsWith(":asc") ? "asc" : "desc" },
    skip: (options.page - 1) * options.pageSize,
    take: options.pageSize,
  });
  const pageCount = Math.ceil(total / options.pageSize);

  return {
    items: records.map((record) => toReviewDto(record, project.slug)),
    total,
    page: options.page,
    pageSize: options.pageSize,
    hasNextPage: options.page < pageCount,
    hasPreviousPage: options.page > 1,
    ...(options.sort ? { sort: options.sort } : {}),
    ...(options.cursor ? { nextCursor: undefined, cursor: options.cursor } : {}),
    filters,
  };
};

export const getReviewItemFromDatabase = async (
  projectIdOrSlug: string,
  reviewItemId: string,
): Promise<ReviewQueueItemDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const record = await prisma.reviewQueueItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }],
    },
  });
  return record ? toReviewDto(record, project.slug) : undefined;
};

const toReviewType = (
  classificationType: NonNullable<CaptureItemDto["classificationType"]>,
): ReviewQueueItemDto["type"] => {
  if (classificationType === "documentation_update") return "documentation_update";
  if (classificationType === "open_question") return "open_question";
  if (classificationType === "memory_rule") return "memory_rule";
  return classificationType;
};

export const sendCaptureItemToReviewInDatabase = async (
  projectIdOrSlug: string,
  captureItemId: string,
): Promise<ReviewQueueItemDto | undefined | "CAPTURE_NOT_CLASSIFIED" | "CAPTURE_ALREADY_IN_REVIEW"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const captureItem = await prisma.captureItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: captureItemId }, { slug: captureItemId }, { readableId: captureItemId }],
    },
  });
  if (!captureItem) return undefined;
  if (captureItem.status === "in_review" || captureItem.linkedReviewItemId) return "CAPTURE_ALREADY_IN_REVIEW";
  if (captureItem.status !== "classified" || !captureItem.classificationType) return "CAPTURE_NOT_CLASSIFIED";

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.captureItem.updateMany({
      where: { id: captureItem.id, status: "classified", linkedReviewItemId: null },
      data: { status: "in_review", updatedBy: "api" },
    });
    if (claimed.count !== 1) return "CAPTURE_ALREADY_IN_REVIEW";

    const createdAt = new Date();
    const slug = `rq-capture-${captureItem.id}`;
    const record = await tx.reviewQueueItem.create({
      data: {
        projectId: project.id,
        slug,
        readableId: slug,
        type: toReviewType(captureItem.classificationType as NonNullable<CaptureItemDto["classificationType"]>),
        title: captureItem.title,
        description: captureItem.content,
        priority: captureItem.confidence && captureItem.confidence >= 90 ? "important" : "normal",
        status: ReviewStatus.pending,
        source: captureItem.source,
        confidence: captureItem.confidence ?? 72,
        approvalState: ApprovalState.pending,
        evidenceStrength: captureItem.evidenceStrength ?? EvidenceStrength.weak,
        verificationState: VerificationState.needs_evidence,
        suggestedAction: captureItem.suggestedAction ?? "Review captured item before project truth changes.",
        createdBy: "api",
        updatedBy: "api",
        sourceType: "capture_item",
        createdAt,
        payloadJson: { captureItemId: captureItem.id },
        provenanceJson: { createdFrom: "capture_send_to_review" },
      },
    });
    await tx.captureItem.update({
      where: { id: captureItem.id },
      data: { linkedReviewItemId: record.slug ?? record.id, updatedBy: "api" },
    });
    return toReviewDto(record, project.slug);
  });
};

export const updateReviewItemInDatabase = async (
  projectIdOrSlug: string,
  reviewItemId: string,
  body: UpdateReviewQueueItemRequestDto,
): Promise<ReviewQueueItemDto | undefined | "REVIEW_ALREADY_DECIDED"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const existing = await prisma.reviewQueueItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }],
    },
  });
  if (!existing) return undefined;
  if (existing.status !== ReviewStatus.pending) return "REVIEW_ALREADY_DECIDED";
  const claimed = await prisma.reviewQueueItem.updateMany({
    where: { id: existing.id, status: ReviewStatus.pending },
    data: {
      ...(body.title !== undefined ? { title: body.title.trim() } : {}),
      ...(body.description !== undefined ? { description: body.description.trim() } : {}),
      ...(body.priority !== undefined ? { priority: body.priority } : {}),
      ...(body.notes !== undefined ? { notes: body.notes.trim() } : {}),
      updatedBy: "api",
    },
  });
  if (claimed.count !== 1) return "REVIEW_ALREADY_DECIDED";
  const record = await prisma.reviewQueueItem.findUniqueOrThrow({ where: { id: existing.id } });
  return toReviewDto(record, project.slug);
};

const statusToApproval = (status: ReviewStatus): ApprovalState => {
  if (status === ReviewStatus.accepted || status === ReviewStatus.converted || status === ReviewStatus.merged) {
    return ApprovalState.approved;
  }
  if (status === ReviewStatus.rejected) return ApprovalState.rejected;
  return ApprovalState.pending;
};

const mutationResult = (
  reviewItemId: string,
  message: string,
  affectedEntities: string[],
  createdEntityId?: string,
): ReviewMutationResponseDto => ({
  success: true,
  message,
  updatedEntityId: reviewItemId,
  ...(createdEntityId ? { createdEntityId } : {}),
  affectedEntities,
});

export const applyReviewActionInDatabase = async (
  projectIdOrSlug: string,
  reviewItemId: string,
  action: "accept" | "reject",
  notes?: string,
): Promise<ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const existing = await prisma.reviewQueueItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }],
    },
  });
  if (!existing) return undefined;
  const status = action === "accept" ? ReviewStatus.accepted : ReviewStatus.rejected;
  const claimed = await prisma.reviewQueueItem.updateMany({
    where: { id: existing.id, status: ReviewStatus.pending },
    data: {
      status,
      approvalState: statusToApproval(status),
      notes,
      updatedBy: "api",
      verifiedAt: action === "accept" ? new Date() : undefined,
      verifiedBy: action === "accept" ? "api" : undefined,
    },
  });
  if (claimed.count !== 1) return "REVIEW_ALREADY_DECIDED";
  return mutationResult(reviewItemId, `Review item '${reviewItemId}' ${action === "accept" ? "accepted" : "rejected"}.`, [reviewItemId]);
};

export const mergeReviewItemInDatabase = async (
  projectIdOrSlug: string,
  reviewItemId: string,
  targetEntityId: string,
  notes?: string,
): Promise<ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED" | "REVIEW_TARGET_NOT_FOUND"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const existing = await prisma.reviewQueueItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }],
    },
  });
  if (!existing) return undefined;
  if (existing.status !== ReviewStatus.pending) return "REVIEW_ALREADY_DECIDED";

  const publicId = {
    projectId: project.id,
    deletedAt: null,
    OR: [{ id: targetEntityId }, { slug: targetEntityId }, { readableId: targetEntityId }],
  };
  const targets = await Promise.all([
    prisma.feature.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.feature),
    prisma.memoryRule.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.memory_rule),
    prisma.knowledgeItem.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.knowledge_item),
    prisma.documentationItem.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.documentation_item),
    prisma.acceptedTruthItem.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.accepted_truth_item),
    prisma.projectUpdate.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.project_update),
    prisma.contextPack.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.context_pack),
    prisma.initiative.findFirst({ where: publicId, select: { id: true } }).then((item) => item && EntityType.initiative),
    prisma.reviewQueueItem.findFirst({
      where: { ...publicId, id: { not: existing.id } },
      select: { id: true },
    }).then((item) => item && EntityType.review_queue_item),
  ]);
  const targetEntityType = targets.find((target) => Boolean(target));
  if (!targetEntityType) return "REVIEW_TARGET_NOT_FOUND";

  const claimed = await prisma.reviewQueueItem.updateMany({
    where: { id: existing.id, status: ReviewStatus.pending },
    data: {
      status: ReviewStatus.merged,
      approvalState: ApprovalState.approved,
      targetEntityType,
      targetEntityId,
      notes,
      updatedBy: "api",
      verifiedAt: new Date(),
      verifiedBy: "api",
    },
  });
  if (claimed.count !== 1) return "REVIEW_ALREADY_DECIDED";
  return mutationResult(reviewItemId, `Review item '${reviewItemId}' merged into '${targetEntityId}'.`, [reviewItemId, targetEntityId]);
};

const toAcceptedTruthKind = (target: ReviewQueueConvertTarget) =>
  target === "documentation_update" ? "documentation" : target;

export const convertReviewItemInDatabase = async (
  projectIdOrSlug: string,
  reviewItemId: string,
  target: ReviewQueueConvertTarget,
  notes?: string,
): Promise<ReviewMutationResponseDto | undefined | "REVIEW_ALREADY_DECIDED"> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const existing = await prisma.reviewQueueItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }],
    },
  });
  if (!existing) return undefined;
  if (existing.status !== ReviewStatus.pending) return "REVIEW_ALREADY_DECIDED";
  const createdEntityId = `truth-converted-${target}-${existing.id}`;
  const converted = await prisma.$transaction(async (tx) => {
    const claimed = await tx.reviewQueueItem.updateMany({
      where: { id: existing.id, status: ReviewStatus.pending },
      data: {
        status: ReviewStatus.converted,
        approvalState: ApprovalState.approved,
        createdEntityId,
        createdEntityType: EntityType.accepted_truth_item,
        payloadJson: {
          ...(isRecord(existing.payloadJson) ? existing.payloadJson : {}),
          convertedTarget: target,
        },
        notes,
        updatedBy: "api",
        verifiedAt: new Date(),
        verifiedBy: "api",
      },
    });
    if (claimed.count !== 1) return false;
    await tx.acceptedTruthItem.create({
      data: {
        projectId: project.id,
        slug: createdEntityId,
        readableId: createdEntityId,
        sourceReviewItemId: existing.id,
        kind: toAcceptedTruthKind(target),
        title: existing.title,
        summary: existing.description,
        status: "converted",
        source: existing.source,
        confidence: existing.confidence,
        approvalState: ApprovalState.approved,
        evidenceStrength: existing.evidenceStrength,
        verificationState: VerificationState.verified,
        payloadJson: { reviewItemId: existing.id, convertedTarget: target },
        provenanceJson: { createdFrom: "review_queue_convert" },
        createdBy: "api",
        verifiedAt: new Date(),
        verifiedBy: "api",
      },
    });
    return true;
  });
  if (!converted) return "REVIEW_ALREADY_DECIDED";
  return mutationResult(reviewItemId, `Review item '${reviewItemId}' converted into durable ${target} accepted-truth artifact '${createdEntityId}'.`, [reviewItemId, createdEntityId], createdEntityId);
};
