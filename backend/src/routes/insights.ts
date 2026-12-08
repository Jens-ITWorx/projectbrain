import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import {
  applyInsightFilters,
  findInsight,
  listInsightsForProject,
  reviewInsight,
} from "../fixtures/insightFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  InsightListFilters,
  InsightReviewAction,
  InsightSeverity,
  InsightStatus,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const insightParamsSchema = z.object({ projectId: idSchema, insightId: idSchema });
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const insightQuerySchema = paginationQuerySchema.extend({
  category: z.string().optional(),
  severity: z.string().optional(),
  status: z.string().optional(),
  confidence: z.coerce.number().optional(),
  reviewed: z.coerce.boolean().optional(),
});
const reviewBodySchema = z.object({
  action: z.string().optional(),
  reason: z.string().optional(),
});
const reviewActions = ["accept", "reject", "ignore"] as const;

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

const sendProjectNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "PROJECT_NOT_FOUND",
      `Project '${projectId}' was not found.`,
      getRequestId(request),
    ),
  );

const ensureProject = (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
) => {
  const project = findProject(projectId);
  if (!project) {
    sendProjectNotFound(request, reply, projectId);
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

const toFilters = (
  query: z.output<typeof insightQuerySchema>,
): InsightListFilters => ({
  ...(query.category ? { category: splitCsv(query.category) } : {}),
  ...(query.severity
    ? { severity: splitCsv(query.severity) as InsightSeverity[] }
    : {}),
  ...(query.status ? { status: splitCsv(query.status) as InsightStatus[] } : {}),
  ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
  ...(query.reviewed !== undefined ? { reviewed: query.reviewed } : {}),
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

const sendInsightNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  insightId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "INSIGHT_NOT_FOUND",
      `Insight '${insightId}' was not found.`,
      getRequestId(request),
    ),
  );

export const registerInsightRoutes = async (app: FastifyInstance) => {
  app.get("/api/projects/:projectId/insights", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(insightQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);
    const insights = sortByField(
      applyInsightFilters(listInsightsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(insights, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/insights/:insightId",
    async (request, reply) => {
      const params = parseParams(insightParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;
      const insight = findInsight(params.projectId, params.insightId);
      if (!insight) return sendInsightNotFound(request, reply, params.insightId);
      return successEnvelope(insight, getRequestId(request));
    },
  );

  app.patch(
    "/api/projects/:projectId/insights/:insightId/review",
    async (request, reply) => {
      const params = parseParams(insightParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;

      const idempotencyKey = getRequiredIdempotencyKey(request, reply);
      if (!idempotencyKey) return reply;
      const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
      const replay = getIdempotentResponse<unknown>(cacheKey);
      if (replay) return reply.status(replay.statusCode).send(replay.body);

      const parsedBody = reviewBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        sendValidationError(request, reply, parsedBody.error.issues);
        return reply;
      }

      const action = parsedBody.data.action as InsightReviewAction | undefined;
      if (!action || !reviewActions.includes(action)) {
        return reply.status(400).send(
          errorEnvelope(
            "REVIEW_ACTION_INVALID",
            "Review action must be accept, reject, or ignore.",
            getRequestId(request),
          ),
        );
      }

      const insight = reviewInsight(
        params.projectId,
        params.insightId,
        action,
        parsedBody.data.reason,
      );
      if (!insight) return sendInsightNotFound(request, reply, params.insightId);

      const body = successEnvelope(insight, getRequestId(request));
      setIdempotentResponse(cacheKey, { statusCode: 200, body });
      return reply.status(200).send(body);
    },
  );
};
