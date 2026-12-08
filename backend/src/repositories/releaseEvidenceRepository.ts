import {
  ApprovalState,
  EntityType,
  EvidenceStrength,
  VerificationState,
  type Prisma,
} from "@prisma/client";
import { prisma } from "../db/prisma.js";
import type {
  ApprovalState as ApprovalStateDto,
  CreateReleaseEvidenceRecordRequestDto,
  EvidenceStrength as EvidenceStrengthDto,
  ReleaseEvidenceKind,
  ReleaseEvidenceListFilters,
  ReleaseEvidenceRecordDto,
  ReleaseEvidenceStatus,
  VerificationState as VerificationStateDto,
} from "../types/api.js";

type ProjectRecord = { id: string; slug: string };
type ReleaseEvidenceRecord = Prisma.ReleaseEvidenceRecordGetPayload<Record<string, never>>;

const findProjectRecord = (projectIdOrSlug: string): Promise<ProjectRecord | null> =>
  prisma.project.findFirst({
    where: {
      deletedAt: null,
      OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }],
    },
    select: { id: true, slug: true },
  });

const toEvidenceStrengthEnum = (
  value: EvidenceStrengthDto | string | null | undefined,
): EvidenceStrength => {
  if (value === "verified") return EvidenceStrength.verified;
  if (value === "strong") return EvidenceStrength.strong;
  if (value === "medium") return EvidenceStrength.medium;
  return EvidenceStrength.weak;
};

const toVerificationStateEnum = (
  value: VerificationStateDto | string | null | undefined,
): VerificationState => {
  if (value === "blocked") return VerificationState.blocked;
  if (value === "needs evidence" || value === "needs_evidence") return VerificationState.needs_evidence;
  if (value === "unverified") return VerificationState.unverified;
  return VerificationState.verified;
};

const toVerificationStateDto = (value: VerificationState): VerificationStateDto =>
  value === VerificationState.needs_evidence ? "needs evidence" : value;

const toDto = (record: ReleaseEvidenceRecord, projectSlug: string): ReleaseEvidenceRecordDto => ({
  id: record.slug ?? record.readableId ?? record.id,
  projectId: projectSlug,
  capturedAt: record.capturedAt.toISOString(),
  kind: record.kind as ReleaseEvidenceKind,
  title: record.title,
  summary: record.summary,
  status: record.status as ReleaseEvidenceStatus,
  ...(record.command ? { command: record.command } : {}),
  ...(record.outputText ? { outputText: record.outputText } : {}),
  ...(record.route ? { route: record.route } : {}),
  source: record.source,
  confidence: record.confidence,
  approvalState: record.approvalState as ApprovalStateDto,
  evidenceStrength: record.evidenceStrength,
  verificationState: toVerificationStateDto(record.verificationState),
  createdBy: record.createdBy,
  ...(record.verifiedAt ? { verifiedAt: record.verifiedAt.toISOString() } : {}),
  ...(record.verifiedBy ? { verifiedBy: record.verifiedBy } : {}),
  ...(record.metadataJson && typeof record.metadataJson === "object" && !Array.isArray(record.metadataJson)
    ? { metadata: record.metadataJson as Record<string, unknown> }
    : {}),
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

const paginateMeta = <T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
  sort?: string,
  filters?: Record<string, unknown>,
) => ({
  items,
  total,
  page,
  pageSize,
  hasNextPage: page < Math.ceil(total / pageSize),
  hasPreviousPage: page > 1,
  ...(sort ? { sort } : {}),
  ...(filters ? { filters: filters as Record<string, string | number | boolean | string[]> } : {}),
});

export const listReleaseEvidenceRecordsFromDatabase = async (
  projectIdOrSlug: string,
  filters: ReleaseEvidenceListFilters,
  options: { page: number; pageSize: number; sort?: string },
) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const where: Prisma.ReleaseEvidenceRecordWhereInput = {
    projectId: project.id,
    deletedAt: null,
    ...(filters.kind?.length ? { kind: { in: filters.kind } } : {}),
    ...(filters.status?.length ? { status: { in: filters.status } } : {}),
    ...(filters.evidenceStrength?.length
      ? { evidenceStrength: { in: filters.evidenceStrength.map(toEvidenceStrengthEnum) } }
      : {}),
    ...(filters.verificationState?.length
      ? { verificationState: { in: filters.verificationState.map(toVerificationStateEnum) } }
      : {}),
    ...(filters.source?.length ? { source: { in: filters.source } } : {}),
    ...(filters.createdBy?.length ? { createdBy: { in: filters.createdBy } } : {}),
  };
  const total = await prisma.releaseEvidenceRecord.count({ where });
  const records = await prisma.releaseEvidenceRecord.findMany({
    where,
    orderBy: { capturedAt: options.sort?.endsWith(":asc") ? "asc" : "desc" },
    skip: (options.page - 1) * options.pageSize,
    take: options.pageSize,
  });
  return paginateMeta(
    records.map((record) => toDto(record, project.slug)),
    total,
    options.page,
    options.pageSize,
    options.sort,
    filters,
  );
};

export const getReleaseEvidenceRecordFromDatabase = async (
  projectIdOrSlug: string,
  releaseEvidenceId: string,
) => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const record = await prisma.releaseEvidenceRecord.findFirst({
    where: {
      projectId: project.id,
      deletedAt: null,
      OR: [
        { id: releaseEvidenceId },
        { slug: releaseEvidenceId },
        { readableId: releaseEvidenceId },
      ],
    },
  });
  if (!record) return "RELEASE_EVIDENCE_NOT_FOUND" as const;
  return toDto(record, project.slug);
};

export const createReleaseEvidenceRecordInDatabase = async (
  projectIdOrSlug: string,
  body: CreateReleaseEvidenceRecordRequestDto,
): Promise<ReleaseEvidenceRecordDto | undefined> => {
  const project = await findProjectRecord(projectIdOrSlug);
  if (!project) return undefined;
  const capturedAt = new Date();
  const slug = `rel-${project.slug}-${capturedAt.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
  const verificationState = toVerificationStateEnum(body.verificationState ?? "verified");
  const evidenceStrength = toEvidenceStrengthEnum(body.evidenceStrength ?? "verified");
  const verifiedAt = verificationState === VerificationState.verified ? capturedAt : undefined;
  const record = await prisma.releaseEvidenceRecord.create({
    data: {
      projectId: project.id,
      slug,
      readableId: slug,
      capturedAt,
      kind: body.kind,
      title: body.title,
      summary: body.summary,
      status: body.status ?? "captured",
      command: body.command,
      outputText: body.outputText,
      route: body.route,
      source: body.source ?? "runtime_readiness",
      confidence: body.confidence ?? 100,
      approvalState: ApprovalState.approved,
      evidenceStrength,
      verificationState,
      metadataJson: (body.metadata ?? {}) as Prisma.InputJsonValue,
      provenanceJson: {
        createdFrom: "release-evidence-api",
        sourceType: "runtime_readiness",
      },
      createdBy: body.createdBy ?? "api",
      verifiedAt,
      verifiedBy: body.verifiedBy ?? (verifiedAt ? "api" : undefined),
    },
  });
  await prisma.activityEvent.create({
    data: {
      projectId: project.id,
      entityType: EntityType.release_evidence_record,
      entityId: record.id,
      eventType: "release_evidence_captured",
      actor: body.createdBy ?? "api",
      payloadJson: {
        kind: record.kind,
        title: record.title,
        status: record.status,
        route: record.route,
      },
    },
  });
  return toDto(record, project.slug);
};
