import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import type { ApprovalState, EvidenceDto, EvidenceType } from "../types/api.js";

const toPublicId = (value: { slug: string | null; readableId: string | null; id: string }) =>
  value.slug ?? value.readableId ?? value.id;

type EvidenceMetadata = {
  linkedEntity?: EvidenceDto["linkedEntity"];
  featureIds?: string[];
  route?: string;
};

type DbEvidenceRecord = {
  id: string;
  projectId: string;
  slug: string | null;
  readableId: string | null;
  type: string;
  source: string;
  confidence: number;
  approvalState: string;
  reason: string;
  metadataJson: Prisma.JsonValue | null;
  lastSeen: Date;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const toEvidenceMetadata = (value: Prisma.JsonValue | null): EvidenceMetadata => {
  if (!isRecord(value)) return {};
  return value as EvidenceMetadata;
};

const findProjectRecordBySlugOrId = (projectIdOrSlug: string) =>
  prisma.project.findFirst({
    where: {
      deletedAt: null,
      OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }],
    },
  });

const toEvidenceDto = (
  evidence: DbEvidenceRecord,
  projectSlug: string,
): EvidenceDto => {
  const metadata = toEvidenceMetadata(evidence.metadataJson);

  return {
    id: toPublicId(evidence),
    projectId: projectSlug,
    type: evidence.type as EvidenceType,
    linkedEntity: metadata.linkedEntity ?? {
      type: "feature",
      id: "unknown",
      label: "Unknown linked entity",
    },
    featureIds: metadata.featureIds ?? [],
    source: evidence.source,
    confidence: evidence.confidence,
    reason: evidence.reason,
    lastSeen: evidence.lastSeen.toISOString(),
    approvalState: evidence.approvalState as ApprovalState,
    route: metadata.route,
  };
};

export const listEvidenceForProject = async (
  projectIdOrSlug: string,
): Promise<EvidenceDto[] | undefined> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  if (!project) return undefined;

  const evidence = await prisma.evidence.findMany({
    where: {
      projectId: project.id,
      deletedAt: null,
    },
    orderBy: [{ lastSeen: "desc" }],
  });

  return evidence.map((item) => toEvidenceDto(item, project.slug));
};

export const getEvidenceBySlugOrId = async (
  projectIdOrSlug: string,
  evidenceIdOrSlug: string,
): Promise<EvidenceDto | undefined> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  if (!project) return undefined;

  const evidence = await prisma.evidence.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [{ id: evidenceIdOrSlug }, { slug: evidenceIdOrSlug }, { readableId: evidenceIdOrSlug }],
    },
  });

  if (!evidence) return undefined;

  return toEvidenceDto(evidence, project.slug);
};

export const listEvidenceForFeature = async (
  projectIdOrSlug: string,
  featureIdOrSlug: string,
): Promise<EvidenceDto[] | undefined> => {
  const evidence = await listEvidenceForProject(projectIdOrSlug);
  if (!evidence) return undefined;

  return evidence.filter((item) => item.featureIds.includes(featureIdOrSlug));
};

export const projectExists = async (projectIdOrSlug: string): Promise<boolean> => {
  const project = await findProjectRecordBySlugOrId(projectIdOrSlug);
  return Boolean(project);
};
