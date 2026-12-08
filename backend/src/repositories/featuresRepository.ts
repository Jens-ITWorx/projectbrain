import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import type {
  CodeEvidenceDto,
  EvidenceStrength,
  FeatureDto,
  FeatureStatus,
} from "../types/api.js";

const toPublicId = (value: { slug: string | null; readableId: string | null; id: string }) =>
  value.slug ?? value.readableId ?? value.id;

type FeatureMetadata = {
  bugCount?: number;
  taskCount?: number;
  decisionCount?: number;
  codeEvidence?: CodeEvidenceDto[];
  aiSuggestionCount?: number;
  evidenceIds?: string[];
  initiativeId?: string;
};

type DbFeatureRecord = {
  id: string;
  projectId: string;
  featureGroupId: string;
  slug: string | null;
  readableId: string | null;
  name: string;
  description: string;
  status: string;
  lifecycle: FeatureDto["lifecycle"];
  intent: string | null;
  confidence: number;
  health: number;
  evidenceStrength: string | null;
  trustJson: Prisma.JsonValue | null;
  featureGroup?: {
    id: string;
    slug: string | null;
    readableId: string | null;
  } | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const toFeatureMetadata = (value: Prisma.JsonValue | null): FeatureMetadata => {
  if (!isRecord(value)) return {};
  return value as FeatureMetadata;
};

const findProjectRecordBySlugOrId = (projectIdOrSlug: string) =>
  prisma.project.findFirst({
    where: {
      deletedAt: null,
      OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }],
    },
  });

const mapFeatureStatus = (status: string): FeatureStatus => {
  if (status === "done") return "Done";
  if (status === "in_progress") return "In Progress";
  return "Todo";
};

const toFeatureDto = (feature: DbFeatureRecord, projectSlug: string): FeatureDto => {
  const metadata = toFeatureMetadata(feature.trustJson);

  return {
    id: toPublicId(feature),
    projectId: projectSlug,
    groupId: feature.featureGroup ? toPublicId(feature.featureGroup) : feature.featureGroupId,
    name: feature.name,
    description: feature.description,
    status: mapFeatureStatus(feature.status),
    lifecycle: feature.lifecycle,
    intent: feature.intent ?? undefined,
    initiativeId: metadata.initiativeId,
    evidenceStrength: feature.evidenceStrength as EvidenceStrength | undefined,
    confidence: feature.confidence,
    health: feature.health,
    bugCount: metadata.bugCount ?? 0,
    taskCount: metadata.taskCount ?? 0,
    decisionCount: metadata.decisionCount ?? 0,
    codeEvidence: metadata.codeEvidence ?? [],
    aiSuggestionCount: metadata.aiSuggestionCount ?? 0,
    evidenceIds: metadata.evidenceIds ?? [],
  };
};

export const listFeaturesForProject = async (
  projectIdOrSlug: string,
): Promise<FeatureDto[] | undefined> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  if (!project) return undefined;

  const features = await prisma.feature.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
    },
    orderBy: [{ name: "asc" }],
    include: {
      featureGroup: true,
    },
  });

  return features.map((feature) => toFeatureDto(feature, project.slug));
};

export const getFeatureBySlugOrId = async (
  projectIdOrSlug: string,
  featureIdOrSlug: string,
): Promise<FeatureDto | undefined> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  if (!project) return undefined;

  const feature = await prisma.feature.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: featureIdOrSlug }, { slug: featureIdOrSlug }, { readableId: featureIdOrSlug }],
    },
    include: {
      featureGroup: true,
    },
  });

  if (!feature) return undefined;

  return toFeatureDto(feature, project.slug);
};

export const projectExists = async (projectIdOrSlug: string): Promise<boolean> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  return Boolean(project);
};
