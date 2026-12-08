import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import {
  applyRegressionFilters,
  convertRegressionToRule,
  createRegression,
  findRegression,
  listRegressionsForProject,
} from "../fixtures/regressionFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  ConvertRegressionRuleSeverity,
  RegressionListFilters,
  RegressionSeverity,
  RegressionStatus,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const regressionParamsSchema = z.object({
  projectId: idSchema,
  regressionId: idSchema,
});
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const regressionQuerySchema = paginationQuerySchema.extend({
  status: z.string().optional(),
  featureId: z.string().optional(),
  severity: z.string().optional(),
  timesOccurredMin: z.coerce.number().int().min(0).optional(),
  timesOccurredMax: z.coerce.number().int().min(0).optional(),
});
const createRegressionBodySchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  affectedFeatureIds: z.array(z.string()).optional(),
  typicalCause: z.string().optional(),
  preventionRule: z.string().optional(),
  severity: z.enum(["low", "medium", "high", "critical"]).optional(),
});
const convertRegressionBodySchema = z.object({
  ruleTitle: z.string().optional(),
  severity: z.enum(["important", "critical", "do_not_break"]).optional(),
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

type RegressionQuery = z.output<typeof regressionQuerySchema>;
type PaginationQuery = z.output<typeof paginationQuerySchema>;

const toFilters = (query: RegressionQuery): RegressionListFilters => ({
  ...(query.status ? { status: splitCsv(query.status) as RegressionStatus[] } : {}),
  ...(query.featureId ? { featureId: query.featureId } : {}),
  ...(query.severity
    ? { severity: splitCsv(query.severity) as RegressionSeverity[] }
    : {}),
  ...(query.timesOccurredMin !== undefined
    ? { timesOccurredMin: query.timesOccurredMin }
    : {}),
  ...(query.timesOccurredMax !== undefined
    ? { timesOccurredMax: query.timesOccurredMax }
    : {}),
  ...(query.cursor ? { cursor: query.cursor } : {}),
});

const toPaginationInput = (
  query: PaginationQuery,
  filters: PaginationInput["filters"],
): PaginationInput => ({
  page: query.page,
  pageSize: query.pageSize,
  cursor: query.cursor,
  sort: query.sort,
  filters,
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

const sendRegressionNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  regressionId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "REGRESSION_NOT_FOUND",
      `Regression '${regressionId}' was not found.`,
      getRequestId(request),
    ),
  );

export const registerRegressionRoutes = async (app: FastifyInstance) => {
  app.get("/api/projects/:projectId/regressions", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(regressionQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);
    const regressions = sortByField(
      applyRegressionFilters(
        listRegressionsForProject(params.projectId),
        filters,
      ),
      query.sort,
    );

    return successEnvelope(
      paginate(regressions, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/regressions/:regressionId",
    async (request, reply) => {
      const params = parseParams(regressionParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;
      const regression = findRegression(params.projectId, params.regressionId);
      if (!regression) {
        return sendRegressionNotFound(request, reply, params.regressionId);
      }
      return successEnvelope(regression, getRequestId(request));
    },
  );

  app.post("/api/projects/:projectId/regressions", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply);
    if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
    const replay = getIdempotentResponse<unknown>(cacheKey);
    if (replay) return reply.status(replay.statusCode).send(replay.body);

    const parsedBody = createRegressionBodySchema.safeParse(request.body);
    if (!parsedBody.success || !parsedBody.data.title?.trim()) {
      return reply.status(400).send(
        errorEnvelope(
          "REGRESSION_VALIDATION_FAILED",
          "title is required to create a regression.",
          getRequestId(request),
        ),
      );
    }

    const body = successEnvelope(
      createRegression(params.projectId, {
        ...parsedBody.data,
        title: parsedBody.data.title,
      }),
      getRequestId(request),
    );
    setIdempotentResponse(cacheKey, { statusCode: 201, body });
    return reply.status(201).send(body);
  });

  app.post(
    "/api/projects/:projectId/regressions/:regressionId/convert-to-rule",
    async (request, reply) => {
      const params = parseParams(regressionParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;
      const idempotencyKey = getRequiredIdempotencyKey(request, reply);
      if (!idempotencyKey) return reply;
      const cacheKey = getIdempotencyKey(
        request.method,
        request.url,
        idempotencyKey,
      );
      const replay = getIdempotentResponse<unknown>(cacheKey);
      if (replay) return reply.status(replay.statusCode).send(replay.body);

      const parsedBody = convertRegressionBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return reply.status(409).send(
          errorEnvelope(
            "CONVERSION_FAILED",
            "Regression conversion request body is invalid.",
            getRequestId(request),
          ),
        );
      }

      if (!findRegression(params.projectId, params.regressionId)) {
        return sendRegressionNotFound(request, reply, params.regressionId);
      }

      const result = convertRegressionToRule(
        params.projectId,
        params.regressionId,
        parsedBody.data.ruleTitle,
        parsedBody.data.severity as ConvertRegressionRuleSeverity | undefined,
      );
      if (!result) {
        return reply.status(409).send(
          errorEnvelope(
            "CONVERSION_FAILED",
            `Conversion failed for regression '${params.regressionId}'.`,
            getRequestId(request),
          ),
        );
      }

      const body = successEnvelope(result, getRequestId(request));
      setIdempotentResponse(cacheKey, { statusCode: 200, body });
      return reply.status(200).send(body);
    },
  );
};
