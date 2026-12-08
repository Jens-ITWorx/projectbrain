import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import type { AppEnv } from "../config/env.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  AcceptedTruthItemDto,
  AcceptedTruthKind,
  AcceptedTruthListFilters,
  AcceptedTruthStatus,
  EvidenceStrength,
  CreateOperatingLogEntryRequestDto,
  OperatingLogEntryDto,
  OperatingLogEntryType,
  OperatingLogListFilters,
  ProjectUpdateDto,
  ProjectUpdateListFilters,
  ProjectUpdateStatus,
  ProjectUpdateTargetArea,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  createOperatingLogEntryInDatabase,
  createProjectUpdateFromTruthInDatabase,
  applyProjectUpdateInDatabase,
  listAcceptedTruthFromDatabase,
  listOperatingLogEntriesFromDatabase,
  listProjectUpdatesFromDatabase,
  materializeReviewItemAsTruthInDatabase,
} from "../repositories/runtimeRepository.js";
import {
  getIdempotencyKey,
  getDurableIdempotentResponse,
  setDurableIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-_]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const reviewParamsSchema = z.object({ projectId: idSchema, reviewItemId: idSchema });
const truthParamsSchema = z.object({ projectId: idSchema, truthItemId: idSchema });
const updateParamsSchema = z.object({ projectId: idSchema, projectUpdateId: idSchema });
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const truthQuerySchema = paginationQuerySchema.extend({
  kind: z.string().optional(),
  status: z.string().optional(),
  confidence: z.coerce.number().optional(),
  evidenceStrength: z.string().optional(),
  sourceReviewItemId: z.string().optional(),
});
const updateQuerySchema = paginationQuerySchema.extend({
  status: z.string().optional(),
  targetArea: z.string().optional(),
  kind: z.string().optional(),
  sourceTruthItemId: z.string().optional(),
});
const logQuerySchema = paginationQuerySchema.extend({
  type: z.string().optional(),
  source: z.string().optional(),
  importance: z.string().optional(),
  linkedEntityId: z.string().optional(),
});
const operatingLogBodySchema = z.object({
  type: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  linkedEntityIds: z.array(z.string()).optional(),
  source: z.string().optional(),
  importance: z.enum(["critical", "important", "normal", "low"]).optional(),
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

const ensureProject = (request: FastifyRequest, reply: FastifyReply, projectId: string) => {
  const project = findProject(projectId);
  if (!project) {
    reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${projectId}' was not found.`, getRequestId(request)));
    return undefined;
  }
  return project;
};

const splitCsv = (value: string | undefined): string[] =>
  value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];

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

const sortByField = <T extends Record<string, unknown>>(items: T[], sort: string | undefined): T[] => {
  if (!sort) return items;
  const [field, direction = "asc"] = sort.split(":");
  if (!field) return items;
  return [...items].sort((left, right) => {
    const comparison = String(left[field] ?? "").localeCompare(String(right[field] ?? ""), undefined, { numeric: true });
    return direction === "desc" ? -comparison : comparison;
  });
};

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
  useDatabase: boolean,
  callback: (cacheKey: string) => Promise<void> | void,
) => {
  const idempotencyKey = getRequiredIdempotencyKey(request, reply);
  if (!idempotencyKey) return;
  const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
  const replay = await getDurableIdempotentResponse<unknown>(cacheKey, useDatabase);
  if (replay) {
    reply.status(replay.statusCode).send(replay.body);
    return;
  }
  await callback(cacheKey);
};

const nowIso = () => new Date().toISOString();
const fixtureTruth: AcceptedTruthItemDto[] = [];
const fixtureUpdates: ProjectUpdateDto[] = [];
const fixtureLogs: OperatingLogEntryDto[] = [];

const fixturePaginate = <T extends Record<string, unknown>>(
  items: T[],
  query: z.output<typeof paginationQuerySchema>,
  filters: PaginationInput["filters"],
) => paginate(sortByField(items, query.sort), toPaginationInput(query, filters));

const truthFilters = (query: z.output<typeof truthQuerySchema>): AcceptedTruthListFilters => ({
  ...(query.kind ? { kind: splitCsv(query.kind) as AcceptedTruthKind[] } : {}),
  ...(query.status ? { status: splitCsv(query.status) as AcceptedTruthStatus[] } : {}),
  ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
  ...(query.evidenceStrength ? { evidenceStrength: splitCsv(query.evidenceStrength) as EvidenceStrength[] } : {}),
  ...(query.sourceReviewItemId ? { sourceReviewItemId: query.sourceReviewItemId } : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const updateFilters = (query: z.output<typeof updateQuerySchema>): ProjectUpdateListFilters => ({
  ...(query.status ? { status: splitCsv(query.status) as ProjectUpdateStatus[] } : {}),
  ...(query.targetArea ? { targetArea: splitCsv(query.targetArea) as ProjectUpdateTargetArea[] } : {}),
  ...(query.kind ? { kind: splitCsv(query.kind) as AcceptedTruthKind[] } : {}),
  ...(query.sourceTruthItemId ? { sourceTruthItemId: query.sourceTruthItemId } : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const logFilters = (query: z.output<typeof logQuerySchema>): OperatingLogListFilters => ({
  ...(query.type ? { type: splitCsv(query.type) as OperatingLogEntryType[] } : {}),
  ...(query.source ? { source: splitCsv(query.source) } : {}),
  ...(query.importance ? { importance: splitCsv(query.importance) as OperatingLogListFilters["importance"] } : {}),
  ...(query.linkedEntityId ? { linkedEntityId: query.linkedEntityId } : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

type RuntimePersistenceRoutesOptions = { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"] };

export const registerRuntimePersistenceRoutes = async (
  app: FastifyInstance,
  options: RuntimePersistenceRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";

  app.get("/api/projects/:projectId/accepted-truth", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(truthQuerySchema, request, reply);
    if (!query) return reply;
    const filters = truthFilters(query);
    if (useDatabase) {
      const result = await listAcceptedTruthFromDatabase(params.projectId, filters, { page: query.page, pageSize: query.pageSize, sort: query.sort });
      if (!result) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
      return successEnvelope(result, getRequestId(request));
    }
    const items = fixtureTruth.filter((item) => item.projectId === params.projectId);
    return successEnvelope(fixturePaginate(items, query, filters), getRequestId(request));
  });

  app.post("/api/projects/:projectId/review-queue/:reviewItemId/materialize-truth", async (request, reply) => {
    const params = parseParams(reviewParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    await withMutation(request, reply, useDatabase, async (cacheKey) => {
      if (useDatabase) {
        const result = await materializeReviewItemAsTruthInDatabase(params.projectId, params.reviewItemId);
        if (!result) return reply.status(404).send(errorEnvelope("REVIEW_ITEM_NOT_FOUND", `Review item '${params.reviewItemId}' was not found.`, getRequestId(request)));
        const body = successEnvelope(result, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        return reply.status(200).send(body);
      }
      const id = `truth-${params.projectId}-${Date.now()}`;
      const truth: AcceptedTruthItemDto = {
        id,
        projectId: params.projectId,
        sourceReviewItemId: params.reviewItemId,
        kind: "knowledge",
        title: `Accepted truth from ${params.reviewItemId}`,
        summary: "Fixture-mode accepted truth materialized from review queue.",
        status: "accepted",
        source: "review_queue",
        confidence: 72,
        evidenceStrength: "medium",
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      fixtureTruth.unshift(truth);
      const body = successEnvelope({ success: true, message: "Accepted truth materialized.", updatedEntityId: params.reviewItemId, createdEntityId: id, affectedEntities: [params.reviewItemId, id] }, getRequestId(request));
      await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
      return reply.status(200).send(body);
    });
  });

  app.get("/api/projects/:projectId/project-updates", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(updateQuerySchema, request, reply);
    if (!query) return reply;
    const filters = updateFilters(query);
    if (useDatabase) {
      const result = await listProjectUpdatesFromDatabase(params.projectId, filters, { page: query.page, pageSize: query.pageSize, sort: query.sort });
      if (!result) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
      return successEnvelope(result, getRequestId(request));
    }
    const items = fixtureUpdates.filter((item) => item.projectId === params.projectId);
    return successEnvelope(fixturePaginate(items, query, filters), getRequestId(request));
  });

  app.post("/api/projects/:projectId/accepted-truth/:truthItemId/project-updates", async (request, reply) => {
    const params = parseParams(truthParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    await withMutation(request, reply, useDatabase, async (cacheKey) => {
      if (useDatabase) {
        const result = await createProjectUpdateFromTruthInDatabase(params.projectId, params.truthItemId);
        if (!result) return reply.status(404).send(errorEnvelope("ACCEPTED_TRUTH_NOT_FOUND", `Accepted truth '${params.truthItemId}' was not found.`, getRequestId(request)));
        const body = successEnvelope(result, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        return reply.status(200).send(body);
      }
      const truth = fixtureTruth.find((item) => item.id === params.truthItemId && item.projectId === params.projectId);
      if (!truth) return reply.status(404).send(errorEnvelope("ACCEPTED_TRUTH_NOT_FOUND", `Accepted truth '${params.truthItemId}' was not found.`, getRequestId(request)));
      const id = `update-${params.projectId}-${Date.now()}`;
      const update: ProjectUpdateDto = {
        id,
        projectId: params.projectId,
        sourceTruthItemId: truth.id,
        kind: truth.kind,
        title: truth.title,
        summary: truth.summary,
        targetArea: truth.kind === "feature" ? "feature-map" : "knowledge",
        status: "ready",
        confidence: truth.confidence,
        evidenceStrength: truth.evidenceStrength,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      fixtureUpdates.unshift(update);
      const body = successEnvelope({ success: true, message: "Project update prepared.", updatedEntityId: truth.id, createdEntityId: id, affectedEntities: [truth.id, id] }, getRequestId(request));
      await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
      return reply.status(200).send(body);
    });
  });

  app.patch("/api/projects/:projectId/project-updates/:projectUpdateId/apply", async (request, reply) => {
    const params = parseParams(updateParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    await withMutation(request, reply, useDatabase, async (cacheKey) => {
      if (useDatabase) {
        const result = await applyProjectUpdateInDatabase(params.projectId, params.projectUpdateId);
        if (!result) return reply.status(404).send(errorEnvelope("PROJECT_UPDATE_NOT_FOUND", `Project update '${params.projectUpdateId}' was not found.`, getRequestId(request)));
        if (result === "PROJECT_UPDATE_ALREADY_APPLIED") return reply.status(409).send(errorEnvelope("PROJECT_UPDATE_ALREADY_APPLIED", "This project update was already applied.", getRequestId(request)));
        const body = successEnvelope(result, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        return reply.status(200).send(body);
      }
      const update = fixtureUpdates.find((item) => item.id === params.projectUpdateId && item.projectId === params.projectId);
      if (!update) return reply.status(404).send(errorEnvelope("PROJECT_UPDATE_NOT_FOUND", `Project update '${params.projectUpdateId}' was not found.`, getRequestId(request)));
      update.status = "applied";
      update.appliedAt = nowIso();
      update.updatedAt = nowIso();
      const body = successEnvelope({ success: true, message: "Project update applied.", updatedEntityId: update.id, affectedEntities: [update.id, update.sourceTruthItemId] }, getRequestId(request));
      await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
      return reply.status(200).send(body);
    });
  });

  app.get("/api/projects/:projectId/operating-log", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(logQuerySchema, request, reply);
    if (!query) return reply;
    const filters = logFilters(query);
    if (useDatabase) {
      const result = await listOperatingLogEntriesFromDatabase(params.projectId, filters, { page: query.page, pageSize: query.pageSize, sort: query.sort });
      if (!result) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
      return successEnvelope(result, getRequestId(request));
    }
    const items = fixtureLogs.filter((item) => item.projectId === params.projectId);
    return successEnvelope(fixturePaginate(items, query, filters), getRequestId(request));
  });

  app.post("/api/projects/:projectId/operating-log", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const parsedBody = operatingLogBodySchema.safeParse(request.body);
    if (!parsedBody.success) return sendValidationError(request, reply, parsedBody.error.issues);
    await withMutation(request, reply, useDatabase, async (cacheKey) => {
      if (useDatabase) {
        const entry = await createOperatingLogEntryInDatabase(params.projectId, parsedBody.data as CreateOperatingLogEntryRequestDto);
        if (!entry) return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${params.projectId}' was not found.`, getRequestId(request)));
        const body = successEnvelope(entry, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 201, body }, useDatabase);
        return reply.status(201).send(body);
      }
      const entry: OperatingLogEntryDto = {
        id: `log-${params.projectId}-${Date.now()}`,
        projectId: params.projectId,
        timestamp: nowIso(),
        type: parsedBody.data.type as OperatingLogEntryType,
        title: parsedBody.data.title,
        summary: parsedBody.data.summary,
        linkedEntityIds: parsedBody.data.linkedEntityIds ?? [],
        source: parsedBody.data.source ?? "manual",
        importance: parsedBody.data.importance ?? "normal",
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      fixtureLogs.unshift(entry);
      const body = successEnvelope(entry, getRequestId(request));
      await setDurableIdempotentResponse(cacheKey, { statusCode: 201, body }, useDatabase);
      return reply.status(201).send(body);
    });
  });
};
