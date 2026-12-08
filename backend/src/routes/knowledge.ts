import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { findContextPack } from "../fixtures/contextPackFixtures.js";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import {
  applyKnowledgeFilters,
  createKnowledge,
  findKnowledge,
  includeKnowledgeInContextPack,
  listKnowledgeForProject,
  updateKnowledge,
} from "../fixtures/knowledgeFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import {
  createKnowledgeItem as createDatabaseKnowledge,
  getKnowledgeBySlugOrId as getDatabaseKnowledgeBySlugOrId,
  includeKnowledgeInContextPack as includeDatabaseKnowledgeInContextPack,
  listKnowledgeForProject as listDatabaseKnowledgeForProject,
  projectExists as databaseProjectExists,
  updateKnowledgeItem as updateDatabaseKnowledge,
} from "../repositories/p8KnowledgeMemoryRepository.js";
import { getRequestId } from "../plugins/requestId.js";
import type { KnowledgeListFilters } from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import { getIdempotencyKey, getIdempotentResponse, setIdempotentResponse } from "../utils/idempotency.js";

type KnowledgeRouteOptions = { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"] };
const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const knowledgeParamsSchema = z.object({ projectId: idSchema, knowledgeId: idSchema });
const paginationQuerySchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().max(100).default(25), cursor: z.string().optional(), sort: z.string().optional() });
const knowledgeQuerySchema = paginationQuerySchema.extend({ category: z.string().optional(), featureId: z.string().optional(), source: z.string().optional(), confidence: z.coerce.number().optional(), search: z.string().optional() });
const knowledgeBodySchema = z.object({ title: z.string().optional(), category: z.string().optional(), content: z.string().optional(), linkedFeatureIds: z.array(z.string()).optional(), source: z.string().optional(), confidence: z.number().min(0).max(100).optional() });
const includeBodySchema = z.object({ contextPackId: z.string().optional() });

const sendValidationError = (request: FastifyRequest, reply: FastifyReply, validation: z.ZodIssue[]) => reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "Request validation failed", getRequestId(request), validation.map((issue) => ({ field: issue.path.join("."), message: issue.message, code: issue.code }))));
const parseParams = <TSchema extends z.ZodTypeAny>(schema: TSchema, request: FastifyRequest, reply: FastifyReply): z.output<TSchema> | undefined => { const parsed = schema.safeParse(request.params); if (!parsed.success) { sendValidationError(request, reply, parsed.error.issues); return undefined; } return parsed.data; };
const parseQuery = <TSchema extends z.ZodTypeAny>(schema: TSchema, request: FastifyRequest, reply: FastifyReply): z.output<TSchema> | undefined => { const parsed = schema.safeParse(request.query); if (!parsed.success) { sendValidationError(request, reply, parsed.error.issues); return undefined; } return parsed.data; };
const ensureProject = async (request: FastifyRequest, reply: FastifyReply, projectId: string, dataSource: AppEnv["PROJECTBRAIN_DATA_SOURCE"]) => { const exists = dataSource === "database" ? await databaseProjectExists(projectId) : Boolean(findProject(projectId)); if (!exists) { reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${projectId}' was not found.`, getRequestId(request))); return false; } return true; };
const splitCsv = (value: string | undefined): string[] => value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];
const sortByField = <T extends Record<string, unknown>>(items: T[], sort: string | undefined): T[] => { if (!sort) return items; const [field, direction = "asc"] = sort.split(":"); if (!field) return items; return [...items].sort((left, right) => { const comparison = String(left[field] ?? "").localeCompare(String(right[field] ?? ""), undefined, { numeric: true }); return direction === "desc" ? -comparison : comparison; }); };
const toPaginationInput = (query: z.output<typeof paginationQuerySchema>, filters: PaginationInput["filters"]): PaginationInput => ({ page: query.page, pageSize: query.pageSize, cursor: query.cursor, sort: query.sort, filters });
const toFilters = (query: z.output<typeof knowledgeQuerySchema>): KnowledgeListFilters => ({ ...(query.category ? { category: splitCsv(query.category) } : {}), ...(query.featureId ? { featureId: query.featureId } : {}), ...(query.source ? { source: splitCsv(query.source) } : {}), ...(query.confidence !== undefined ? { confidence: query.confidence } : {}), ...(query.search ? { search: query.search } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) });
const getRequiredIdempotencyKey = (request: FastifyRequest, reply: FastifyReply): string | undefined => { const rawKey = request.headers["idempotency-key"]; const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey; if (!idempotencyKey?.trim()) { reply.status(400).send(errorEnvelope("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required.", getRequestId(request))); return undefined; } return idempotencyKey; };
const sendKnowledgeNotFound = (request: FastifyRequest, reply: FastifyReply, knowledgeId: string) => reply.status(404).send(errorEnvelope("KNOWLEDGE_NOT_FOUND", `Knowledge item '${knowledgeId}' was not found.`, getRequestId(request)));
const sendContextPackNotFound = (request: FastifyRequest, reply: FastifyReply, contextPackId: string) => reply.status(404).send(errorEnvelope("CONTEXT_PACK_NOT_FOUND", `Context pack '${contextPackId}' was not found.`, getRequestId(request)));

export const registerKnowledgeRoutes = async (app: FastifyInstance, options: KnowledgeRouteOptions = {}) => {
  const dataSource = options.dataSource ?? "fixture";
  app.get("/api/projects/:projectId/knowledge", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, dataSource))) return reply;
    const query = parseQuery(knowledgeQuerySchema, request, reply); if (!query) return reply;
    const filters = toFilters(query);
    const knowledge = dataSource === "database" ? await listDatabaseKnowledgeForProject(params.projectId, filters) : applyKnowledgeFilters(listKnowledgeForProject(params.projectId), filters);
    return successEnvelope(paginate(sortByField(knowledge, query.sort), toPaginationInput(query, filters)), getRequestId(request));
  });
  app.get("/api/projects/:projectId/knowledge/:knowledgeId", async (request, reply) => {
    const params = parseParams(knowledgeParamsSchema, request, reply); if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, dataSource))) return reply;
    const item = dataSource === "database" ? await getDatabaseKnowledgeBySlugOrId(params.projectId, params.knowledgeId) : findKnowledge(params.projectId, params.knowledgeId);
    if (!item) return sendKnowledgeNotFound(request, reply, params.knowledgeId);
    return successEnvelope(item, getRequestId(request));
  });
  app.post("/api/projects/:projectId/knowledge", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, dataSource))) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply); if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey); const replay = getIdempotentResponse<unknown>(cacheKey); if (replay) return reply.status(replay.statusCode).send(replay.body);
    const parsedBody = knowledgeBodySchema.safeParse(request.body);
    if (!parsedBody.success || !parsedBody.data.title?.trim() || !parsedBody.data.content?.trim()) return reply.status(400).send(errorEnvelope("KNOWLEDGE_VALIDATION_FAILED", "title and content are required to create knowledge.", getRequestId(request)));
    const item = dataSource === "database" ? await createDatabaseKnowledge(params.projectId, { ...parsedBody.data, title: parsedBody.data.title, content: parsedBody.data.content }) : createKnowledge(params.projectId, { ...parsedBody.data, title: parsedBody.data.title, content: parsedBody.data.content });
    const body = successEnvelope(item, getRequestId(request)); setIdempotentResponse(cacheKey, { statusCode: 201, body }); return reply.status(201).send(body);
  });
  app.patch("/api/projects/:projectId/knowledge/:knowledgeId", async (request, reply) => {
    const params = parseParams(knowledgeParamsSchema, request, reply); if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, dataSource))) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply); if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey); const replay = getIdempotentResponse<unknown>(cacheKey); if (replay) return reply.status(replay.statusCode).send(replay.body);
    const parsedBody = knowledgeBodySchema.safeParse(request.body);
    if (!parsedBody.success || (parsedBody.data.title !== undefined && !parsedBody.data.title.trim()) || (parsedBody.data.content !== undefined && !parsedBody.data.content.trim())) return reply.status(400).send(errorEnvelope("KNOWLEDGE_VALIDATION_FAILED", "Knowledge update body is invalid.", getRequestId(request)));
    const item = dataSource === "database" ? await updateDatabaseKnowledge(params.projectId, params.knowledgeId, parsedBody.data) : updateKnowledge(params.projectId, params.knowledgeId, parsedBody.data);
    if (!item) return sendKnowledgeNotFound(request, reply, params.knowledgeId);
    const body = successEnvelope(item, getRequestId(request)); setIdempotentResponse(cacheKey, { statusCode: 200, body }); return reply.status(200).send(body);
  });
  app.post("/api/projects/:projectId/knowledge/:knowledgeId/include-in-context-pack", async (request, reply) => {
    const params = parseParams(knowledgeParamsSchema, request, reply); if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, dataSource))) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply); if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey); const replay = getIdempotentResponse<unknown>(cacheKey); if (replay) return reply.status(replay.statusCode).send(replay.body);
    const parsedBody = includeBodySchema.safeParse(request.body); if (!parsedBody.success || !parsedBody.data.contextPackId?.trim()) return reply.status(400).send(errorEnvelope("INCLUDE_IN_CONTEXT_PACK_FAILED", "contextPackId is required.", getRequestId(request)));
    let item;
    if (dataSource === "database") { try { item = await includeDatabaseKnowledgeInContextPack(params.projectId, params.knowledgeId, parsedBody.data.contextPackId); } catch (error) { if ((error as Error).message === "CONTEXT_PACK_NOT_FOUND") return sendContextPackNotFound(request, reply, parsedBody.data.contextPackId); throw error; } }
    else { if (!findKnowledge(params.projectId, params.knowledgeId)) return sendKnowledgeNotFound(request, reply, params.knowledgeId); if (!findContextPack(params.projectId, parsedBody.data.contextPackId)) return sendContextPackNotFound(request, reply, parsedBody.data.contextPackId); item = includeKnowledgeInContextPack(params.projectId, params.knowledgeId, parsedBody.data.contextPackId); }
    if (!item) return sendKnowledgeNotFound(request, reply, params.knowledgeId);
    const body = successEnvelope(item, getRequestId(request)); setIdempotentResponse(cacheKey, { statusCode: 200, body }); return reply.status(200).send(body);
  });
};
