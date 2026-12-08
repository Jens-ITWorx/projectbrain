import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import type {
  CaptureClassificationDto,
  CaptureClassificationType,
  CaptureItemDto,
  CaptureItemListFilters,
  CaptureItemStatus,
  CaptureItemType,
  CreateCaptureItemRequestDto,
} from "../types/api.js";

type CaptureRecord = Prisma.CaptureItemGetPayload<Record<string, never>>;

type ProjectRecord = { id: string; slug: string };

const toIso = (value: Date): string => value.toISOString();

const findProjectRecord = (projectIdOrSlug: string): Promise<ProjectRecord | null> =>
  prisma.project.findFirst({
    where: {
      deletedAt: null,
      OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }],
    },
    select: { id: true, slug: true },
  });

const toCaptureDto = (
  record: CaptureRecord,
  projectSlug: string,
): CaptureItemDto => ({
  id: record.slug ?? record.readableId ?? record.id,
  projectId: projectSlug,
  type: record.type as CaptureItemType,
  title: record.title,
  content: record.content,
  source: record.source,
  status: record.status as CaptureItemStatus,
  ...(record.classificationType
    ? { classificationType: record.classificationType as CaptureClassificationType }
    : {}),
  ...(record.confidence !== null ? { confidence: record.confidence } : {}),
  ...(record.evidenceStrength ? { evidenceStrength: record.evidenceStrength } : {}),
  ...(record.suggestedAction ? { suggestedAction: record.suggestedAction } : {}),
  createdAt: toIso(record.createdAt),
  updatedAt: toIso(record.updatedAt),
  ...(record.linkedReviewItemId ? { linkedReviewItemId: record.linkedReviewItemId } : {}),
});

const splitSearch = (value: string | undefined): string | undefined =>
  value?.trim() || undefined;

const toWhere = (
  projectId: string,
  filters: CaptureItemListFilters = {},
): Prisma.CaptureItemWhereInput => ({
  projectId,
  deletedAt: null,
  ...(filters.status?.length ? { status: { in: filters.status } } : {}),
  ...(filters.type?.length ? { type: { in: filters.type } } : {}),
  ...(filters.source?.length ? { source: { in: filters.source } } : {}),
  ...(filters.confidence !== undefined ? { confidence: filters.confidence } : {}),
  ...(filters.classificationType?.length
    ? { classificationType: { in: filters.classificationType } }
    : {}),
});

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
  if (text.includes("task") || text.includes("todo")) {
    return {
      classificationType: "task",
      confidence: 80,
      evidenceStrength: "medium",
      suggestedAction: "Send to review as task candidate.",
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

export const listCaptureItemsFromDatabase = async (
  projectIdOrSlug: string,
  filters: CaptureItemListFilters,
  options: { page: number; pageSize: number; cursor?: string; sort?: string },
) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;

  const where = toWhere(project.id, filters);
  const total = await prisma.captureItem.count({ where });
  const records = await prisma.captureItem.findMany({
    where,
    orderBy: { createdAt: options.sort?.endsWith(":asc") ? "asc" : "desc" },
    skip: (options.page - 1) * options.pageSize,
    take: options.pageSize,
  });

  const pageCount = Math.ceil(total / options.pageSize);
  return {
    items: records.map((record) => toCaptureDto(record, project.slug)),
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

export const getCaptureItemFromDatabase = async (
  projectIdOrSlug: string,
  captureItemId: string,
): Promise<CaptureItemDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;

  const record = await prisma.captureItem.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: captureItemId }, { slug: captureItemId }, { readableId: captureItemId }],
    },
  });
  return record ? toCaptureDto(record, project.slug) : undefined;
};

export const createCaptureItemInDatabase = async (
  projectIdOrSlug: string,
  body: CreateCaptureItemRequestDto,
): Promise<CaptureItemDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;

  const createdAt = new Date();
  const title = body.content.trim().slice(0, 64) || "Captured item";
  const slug = `cap-${project.slug}-${createdAt.getTime()}`;
  const record = await prisma.captureItem.create({
    data: {
      projectId: project.id,
      slug,
      readableId: slug,
      type: body.type,
      title,
      content: body.content.trim(),
      source: body.source?.trim() || "manual",
      status: "captured",
      sourceType: "runtime_api",
      createdBy: "api",
      updatedBy: "api",
      createdAt,
      metadataJson: {},
      provenanceJson: { createdFrom: "P5 capture API" },
    },
  });

  return toCaptureDto(record, project.slug);
};

export const classifyCaptureItemInDatabase = async (
  projectIdOrSlug: string,
  captureItemId: string,
): Promise<CaptureClassificationDto | undefined | "CAPTURE_ALREADY_IN_REVIEW"> => {
  const item = await getCaptureItemFromDatabase(projectIdOrSlug, captureItemId);
  if (!item) return undefined;
  if (item.status === "in_review") return "CAPTURE_ALREADY_IN_REVIEW";
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;

  const classification = classifyContent(item);
  const update = await prisma.captureItem.updateMany({
    where: {
      projectId: project.id,
      deletedAt: null,
      status: { in: ["captured", "classified"] },
      linkedReviewItemId: null,
      OR: [{ id: captureItemId }, { slug: captureItemId }, { readableId: captureItemId }],
    },
    data: {
      status: "classified",
      classificationType: classification.classificationType,
      confidence: classification.confidence,
      evidenceStrength: classification.evidenceStrength,
      suggestedAction: classification.suggestedAction,
      updatedBy: "api",
    },
  });
  if (update.count !== 1) return "CAPTURE_ALREADY_IN_REVIEW";

  return {
    captureItemId,
    ...classification,
  };
};
