import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import type { AppEnv } from "../config/env.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  CreateReleaseEvidenceRecordRequestDto,
  EvidenceStrength,
  ReleaseEvidenceKind,
  ReleaseEvidenceListFilters,
  ReleaseEvidenceRecordDto,
  ReleaseEvidenceStatus,
  VerificationState,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";
import {
  createReleaseEvidenceRecordInDatabase,
  getReleaseEvidenceRecordFromDatabase,
  listReleaseEvidenceRecordsFromDatabase,
} from "../repositories/releaseEvidenceRepository.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-_]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const evidenceParamsSchema = z.object({ projectId: idSchema, releaseEvidenceId: idSchema });
const releaseEvidenceKindSchema = z.enum([
  "validation",
  "tower_smoke",
  "browser_audit",
  "backup",
  "restore_dry_run",
  "deployment",
  "release_gate",
  "operator_note",
]);
const releaseEvidenceStatusSchema = z.enum(["captured", "verified", "rejected", "superseded"]);
const evidenceStrengthSchema = z.enum(["weak", "medium", "strong", "verified"]);
const verificationStateSchema = z.enum(["unverified", "needs evidence", "verified", "blocked"]);
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const releaseEvidenceQuerySchema = paginationQuerySchema.extend({
  kind: z.string().optional(),
  status: z.string().optional(),
  evidenceStrength: z.string().optional(),
  verificationState: z.string().optional(),
  source: z.string().optional(),
  createdBy: z.string().optional(),
});
const releaseEvidenceBodySchema = z.object({
  kind: releaseEvidenceKindSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  status: releaseEvidenceStatusSchema.optional(),
  command: z.string().optional(),
  outputText: z.string().optional(),
  route: z.string().optional(),
  source: z.string().optional(),
  confidence: z.coerce.number().int().min(0).max(100).optional(),
  evidenceStrength: evidenceStrengthSchema.optional(),
  verificationState: verificationStateSchema.optional(),
  createdBy: z.string().optional(),
  verifiedBy: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const sendValidationError = (
  request: FastifyRequest,
  reply: FastifyReply,
  validation: z.ZodIssue[],
) =>
  reply.status(400).send(
    errorEnvelope(
      "VALIDATION_ERROR",
      "Request validation failed",
      getRequestId(request),
      validation.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    ),
  );

const parseParams = <TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  request: FastifyRequest,
  reply: FastifyReply,
): z.output<TSchema> | undefined => {
  const parsed = schema.safeParse(request.params);
  if (!parsed.success) {
    sendValidationError(request, reply, parsed.error.issues);
    return undefined;
  }
  return parsed.data;
};

const parseQuery = <TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  request: FastifyRequest,
  reply: FastifyReply,
): z.output<TSchema> | undefined => {
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    sendValidationError(request, reply, parsed.error.issues);
    return undefined;
  }
  return parsed.data;
};

const splitCsv = (value: string | undefined): string[] =>
  value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];

const getRequiredIdempotencyKey = (request: FastifyRequest, reply: FastifyReply): string | undefined => {
  const rawKey = request.headers["idempotency-key"];
  const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
  if (!idempotencyKey?.trim()) {
    reply.status(400).send(errorEnvelope("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required.", getRequestId(request)));
    return undefined;
  }
  return idempotencyKey;
};

const withMutation = async (
  request: FastifyRequest,
  reply: FastifyReply,
  callback: (cacheKey: string) => Promise<void> | void,
) => {
  const idempotencyKey = getRequiredIdempotencyKey(request, reply);
  if (!idempotencyKey) return;
  const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
  const replay = getIdempotentResponse<unknown>(cacheKey);
  if (replay) {
    reply.status(replay.statusCode).send(replay.body);
    return;
  }
  await callback(cacheKey);
};

const nowIso = () => new Date().toISOString();
const fixtureReleaseEvidence: ReleaseEvidenceRecordDto[] = [
  {
    id: "rel-widefrog-runtime-readiness",
    projectId: "widefrog",
    capturedAt: nowIso(),
    kind: "release_gate",
    title: "Fixture release evidence checklist",
    summary: "Runtime Readiness has fixture-mode release evidence while database mode stores durable records.",
    status: "verified",
    route: "/projects/widefrog/runtime",
    source: "fixture",
    confidence: 80,
    approvalState: "approved",
    evidenceStrength: "medium",
    verificationState: "verified",
    createdBy: "fixture",
    verifiedAt: nowIso(),
    verifiedBy: "fixture",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
];

const sortByField = <T extends Record<string, unknown>>(items: T[], sort: string | undefined): T[] => {
  if (!sort) return items;
  const [field, direction = "asc"] = sort.split(":");
  if (!field) return items;
  return [...items].sort((left, right) => {
    const comparison = String(left[field] ?? "").localeCompare(String(right[field] ?? ""), undefined, { numeric: true });
    return direction === "desc" ? -comparison : comparison;
  });
};

const toPaginationInput = (
  query: z.output<typeof paginationQuerySchema>,
  filters: PaginationInput["filters"],
): PaginationInput => ({
  page: query.page,
  pageSize: query.pageSize,
  cursor: query.cursor,
  sort: query.sort,
  filters,
});

const fixturePaginate = <T extends Record<string, unknown>>(
  items: T[],
  query: z.output<typeof paginationQuerySchema>,
  filters: PaginationInput["filters"],
) => paginate(sortByField(items, query.sort), toPaginationInput(query, filters));

const releaseEvidenceFilters = (
  query: z.output<typeof releaseEvidenceQuerySchema>,
): ReleaseEvidenceListFilters => ({
  ...(query.kind ? { kind: splitCsv(query.kind) as ReleaseEvidenceKind[] } : {}),
  ...(query.status ? { status: splitCsv(query.status) as ReleaseEvidenceStatus[] } : {}),
  ...(query.evidenceStrength ? { evidenceStrength: splitCsv(query.evidenceStrength) as EvidenceStrength[] } : {}),
  ...(query.verificationState ? { verificationState: splitCsv(query.verificationState) as VerificationState[] } : {}),
  ...(query.source ? { source: splitCsv(query.source) } : {}),
  ...(query.createdBy ? { createdBy: splitCsv(query.createdBy) } : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const matchesFixtureFilters = (item: ReleaseEvidenceRecordDto, filters: ReleaseEvidenceListFilters) =>
  (!filters.kind?.length || filters.kind.includes(item.kind)) &&
  (!filters.status?.length || filters.status.includes(item.status)) &&
  (!filters.evidenceStrength?.length || filters.evidenceStrength.includes(item.evidenceStrength)) &&
  (!filters.verificationState?.length || filters.verificationState.includes(item.verificationState)) &&
  (!filters.source?.length || filters.source.includes(item.source)) &&
  (!filters.createdBy?.length || filters.createdBy.includes(item.createdBy));

const ensureFixtureProject = (request: FastifyRequest, reply: FastifyReply, projectId: string) => {
  const project = findProject(projectId);
  if (!project) {
    reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${projectId}' was not found.`, getRequestId(request)));
    return undefined;
  }
  return project;
};

type ReleaseEvidenceRoutesOptions = { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"] };

export const registerReleaseEvidenceRoutes = async (
  app: FastifyInstance,
  options: ReleaseEvidenceRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";

  app.get("/api/projects/:projectId/release-evidence", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    const query = parseQuery(releaseEvidenceQuerySchema, request, reply);
    if (!params || !query) return reply;
    const filters = releaseEvidenceFilters(query);
    if (useDatabase) {
      const result = await listReleaseEvidenceRecordsFromDatabase(params.projectId, filters, { page: query.page, pageSize: query.pageSize, sort: query.sort });
      if (!result) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
      return successEnvelope(result, getRequestId(request));
    }
    const project = ensureFixtureProject(request, reply, params.projectId);
    if (!project) return reply;
    const items = fixtureReleaseEvidence
      .filter((item) => item.projectId === project.id)
      .filter((item) => matchesFixtureFilters(item, filters));
    return successEnvelope(fixturePaginate(items, query, filters), getRequestId(request));
  });

  app.get("/api/projects/:projectId/release-evidence/:releaseEvidenceId", async (request, reply) => {
    const params = parseParams(evidenceParamsSchema, request, reply);
    if (!params) return reply;
    if (useDatabase) {
      const result = await getReleaseEvidenceRecordFromDatabase(params.projectId, params.releaseEvidenceId);
      if (!result) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
      if (result === "RELEASE_EVIDENCE_NOT_FOUND") return reply.status(404).send(errorEnvelope("RELEASE_EVIDENCE_NOT_FOUND", `Release evidence '${params.releaseEvidenceId}' was not found.`, getRequestId(request)));
      return successEnvelope(result, getRequestId(request));
    }
    const project = ensureFixtureProject(request, reply, params.projectId);
    if (!project) return reply;
    const item = fixtureReleaseEvidence.find((entry) => entry.projectId === project.id && entry.id === params.releaseEvidenceId);
    if (!item) return reply.status(404).send(errorEnvelope("RELEASE_EVIDENCE_NOT_FOUND", `Release evidence '${params.releaseEvidenceId}' was not found.`, getRequestId(request)));
    return successEnvelope(item, getRequestId(request));
  });

  app.post("/api/projects/:projectId/release-evidence", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    const parsedBody = releaseEvidenceBodySchema.safeParse(request.body);
    if (!parsedBody.success) return sendValidationError(request, reply, parsedBody.error.issues);
    await withMutation(request, reply, async (cacheKey) => {
      if (useDatabase) {
        const record = await createReleaseEvidenceRecordInDatabase(params.projectId, parsedBody.data as CreateReleaseEvidenceRecordRequestDto);
        if (!record) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
        const body = successEnvelope(record, getRequestId(request));
        setIdempotentResponse(cacheKey, { statusCode: 201, body });
        return reply.status(201).send(body);
      }
      const project = ensureFixtureProject(request, reply, params.projectId);
      if (!project) return;
      const timestamp = nowIso();
      const record: ReleaseEvidenceRecordDto = {
        id: `rel-${project.id}-${Date.now()}`,
        projectId: project.id,
        capturedAt: timestamp,
        kind: parsedBody.data.kind,
        title: parsedBody.data.title,
        summary: parsedBody.data.summary,
        status: parsedBody.data.status ?? "captured",
        ...(parsedBody.data.command ? { command: parsedBody.data.command } : {}),
        ...(parsedBody.data.outputText ? { outputText: parsedBody.data.outputText } : {}),
        ...(parsedBody.data.route ? { route: parsedBody.data.route } : {}),
        source: parsedBody.data.source ?? "fixture",
        confidence: parsedBody.data.confidence ?? 100,
        approvalState: "approved",
        evidenceStrength: parsedBody.data.evidenceStrength ?? "verified",
        verificationState: parsedBody.data.verificationState ?? "verified",
        createdBy: parsedBody.data.createdBy ?? "api",
        verifiedAt: timestamp,
        verifiedBy: parsedBody.data.verifiedBy ?? "api",
        ...(parsedBody.data.metadata ? { metadata: parsedBody.data.metadata } : {}),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      fixtureReleaseEvidence.unshift(record);
      const body = successEnvelope(record, getRequestId(request));
      setIdempotentResponse(cacheKey, { statusCode: 201, body });
      return reply.status(201).send(body);
    });
  });
};
