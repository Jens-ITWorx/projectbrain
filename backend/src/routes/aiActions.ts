import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  applyAIActionFilters,
  applyAIActionRunFilters,
  findAIAction,
  findAIActionRun,
  listAIActionRunsForProject,
  listAIActionsForProject,
  runAIAction,
} from "../fixtures/aiActionFixtures.js";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  AIActionCategory,
  AIActionId,
  AIActionInputSource,
  AIActionListFilters,
  AIActionOutputTarget,
  AIActionRunListFilters,
  AIActionRunStatus,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-_]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const actionParamsSchema = z.object({ projectId: idSchema, actionId: idSchema });
const runParamsSchema = z.object({ projectId: idSchema, runId: idSchema });
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const actionQuerySchema = paginationQuerySchema.extend({
  category: z.string().optional(),
  outputTarget: z.string().optional(),
  sourceType: z.string().optional(),
});
const runQuerySchema = paginationQuerySchema.extend({
  actionId: z.string().optional(),
  status: z.string().optional(),
  outputTarget: z.string().optional(),
  createdFrom: z.string().optional(),
});
const inputSources = [
  "constitution",
  "dna",
  "feature_map",
  "architecture",
  "capture_items",
  "context_pack",
  "checks",
  "manual",
] as const;
const outputTargets = [
  "review_queue",
  "context_pack",
  "documentation",
  "roadmap",
  "current_state",
  "codex_task",
] as const;
const runBodySchema = z.object({
  inputSource: z.enum(inputSources).optional(),
  inputId: z.string().optional(),
  outputTarget: z.enum(outputTargets).optional(),
  objective: z.string().optional(),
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

const ensureProject = (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
) => {
  const project = findProject(projectId);
  if (!project) {
    reply.status(404).send(
      errorEnvelope(
        "PROJECT_NOT_FOUND",
        `Project '${projectId}' was not found.`,
        getRequestId(request),
      ),
    );
    return undefined;
  }
  return project;
};

const splitCsv = (value: string | undefined): string[] =>
  value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];

const sortByField = <T extends Record<string, unknown>>(
  items: T[],
  sort: string | undefined,
): T[] => {
  if (!sort) return items;
  const [field, direction = "asc"] = sort.split(":");
  if (!field) return items;
  return [...items].sort((left, right) => {
    const comparison = String(left[field] ?? "").localeCompare(
      String(right[field] ?? ""),
      undefined,
      { numeric: true },
    );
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

const toActionFilters = (
  query: z.output<typeof actionQuerySchema>,
): AIActionListFilters => ({
  ...(query.category ? { category: splitCsv(query.category) as AIActionCategory[] } : {}),
  ...(query.outputTarget
    ? { outputTarget: splitCsv(query.outputTarget) as AIActionOutputTarget[] }
    : {}),
  ...(query.sourceType
    ? { sourceType: splitCsv(query.sourceType) as AIActionInputSource[] }
    : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const toRunFilters = (
  query: z.output<typeof runQuerySchema>,
): AIActionRunListFilters => ({
  ...(query.actionId ? { actionId: splitCsv(query.actionId) as AIActionId[] } : {}),
  ...(query.status ? { status: splitCsv(query.status) as AIActionRunStatus[] } : {}),
  ...(query.outputTarget
    ? { outputTarget: splitCsv(query.outputTarget) as AIActionOutputTarget[] }
    : {}),
  ...(query.createdFrom ? { createdFrom: splitCsv(query.createdFrom) } : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const getRequiredIdempotencyKey = (
  request: FastifyRequest,
  reply: FastifyReply,
): string | undefined => {
  const rawKey = request.headers["idempotency-key"];
  const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
  if (!idempotencyKey?.trim()) {
    reply.status(400).send(
      errorEnvelope(
        "IDEMPOTENCY_KEY_REQUIRED",
        "Idempotency-Key header is required.",
        getRequestId(request),
      ),
    );
    return undefined;
  }
  return idempotencyKey;
};

const sendActionNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  actionId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "AI_ACTION_NOT_FOUND",
      `AI action '${actionId}' was not found.`,
      getRequestId(request),
    ),
  );

const sendRunNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  runId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "AI_ACTION_RUN_NOT_FOUND",
      `AI action run '${runId}' was not found.`,
      getRequestId(request),
    ),
  );

export const registerAIActionRoutes = async (app: FastifyInstance) => {
  app.get("/api/projects/:projectId/ai-actions", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(actionQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toActionFilters(query);
    const actions = sortByField(
      applyAIActionFilters(listAIActionsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(actions, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get("/api/projects/:projectId/ai-actions/runs", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(runQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toRunFilters(query);
    const runs = sortByField(
      applyAIActionRunFilters(listAIActionRunsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(runs, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/ai-actions/runs/:runId",
    async (request, reply) => {
      const params = parseParams(runParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;
      const run = findAIActionRun(params.projectId, params.runId);
      if (!run) return sendRunNotFound(request, reply, params.runId);
      return successEnvelope(run, getRequestId(request));
    },
  );

  app.post(
    "/api/projects/:projectId/ai-actions/:actionId/run",
    async (request, reply) => {
      const params = parseParams(actionParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;

      const idempotencyKey = getRequiredIdempotencyKey(request, reply);
      if (!idempotencyKey) return reply;
      const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
      const replay = getIdempotentResponse<unknown>(cacheKey);
      if (replay) return reply.status(replay.statusCode).send(replay.body);

      const parsedBody = runBodySchema.safeParse(request.body);
      if (
        !parsedBody.success ||
        (parsedBody.data.objective !== undefined &&
          !parsedBody.data.objective.trim())
      ) {
        return reply.status(400).send(
          errorEnvelope(
            "AI_ACTION_VALIDATION_FAILED",
            "AI action run body is invalid.",
            getRequestId(request),
          ),
        );
      }

      const action = findAIAction(params.projectId, params.actionId);
      if (!action) return sendActionNotFound(request, reply, params.actionId);

      const body = successEnvelope(
        runAIAction(params.projectId, action, parsedBody.data),
        getRequestId(request),
      );
      setIdempotentResponse(cacheKey, { statusCode: 201, body });
      return reply.status(201).send(body);
    },
  );
};
