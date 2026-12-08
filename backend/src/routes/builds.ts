import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  applyBuildFilters,
  createBuild,
  findBuild,
  listBuildsForProject,
} from "../fixtures/buildFixtures.js";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { listContextPacksForProject } from "../fixtures/contextPackFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { selectContextPacks } from "../services/contextPackSelector.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  BuildListFilters,
  BuildStatus,
  BuildValidationResult,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const buildParamsSchema = z.object({ projectId: idSchema, buildId: idSchema });
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const buildQuerySchema = paginationQuerySchema.extend({
  agent: z.string().optional(),
  result: z.string().optional(),
  status: z.string().optional(),
  featureId: z.string().optional(),
  contextPackId: z.string().optional(),
});
const createBuildBodySchema = z.object({
  goal: z.string().optional(),
  agent: z.enum(["codex", "claude", "gpt", "cursor", "manual"]).optional(),
  contextPackId: z.string().optional(),
  promptId: z.string().optional(),
  filesChanged: z.array(z.string()).optional(),
  validationResult: z.string().optional(),
  lessonsLearned: z.array(z.string()).optional(),
  linkedFeatureIds: z.array(z.string()).optional(),
  autoSelectContext: z.boolean().optional().default(true),
  selectionIntent: z.string().max(2000).optional(),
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
    const leftValue = left[field];
    const rightValue = right[field];
    if (leftValue === rightValue) return 0;
    const comparison = String(leftValue ?? "").localeCompare(
      String(rightValue ?? ""),
      undefined,
      { numeric: true },
    );
    return direction === "desc" ? -comparison : comparison;
  });
};

type BuildQuery = z.output<typeof buildQuerySchema>;
type PaginationQuery = z.output<typeof paginationQuerySchema>;

const toFilters = (query: BuildQuery): BuildListFilters => ({
  ...(query.agent ? { agent: splitCsv(query.agent) } : {}),
  ...(query.result
    ? { result: splitCsv(query.result) as BuildValidationResult[] }
    : {}),
  ...(query.status ? { status: splitCsv(query.status) as BuildStatus[] } : {}),
  ...(query.featureId ? { featureId: query.featureId } : {}),
  ...(query.contextPackId ? { contextPackId: query.contextPackId } : {}),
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

export const registerBuildRoutes = async (app: FastifyInstance) => {
  app.get("/api/projects/:projectId/builds", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;

    const query = parseQuery(buildQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);
    const builds = sortByField(
      applyBuildFilters(listBuildsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(builds, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get("/api/projects/:projectId/builds/:buildId", async (request, reply) => {
    const params = parseParams(buildParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;

    const build = findBuild(params.projectId, params.buildId);
    if (!build) {
      return reply.status(404).send(
        errorEnvelope(
          "BUILD_NOT_FOUND",
          `Build '${params.buildId}' was not found.`,
          getRequestId(request),
        ),
      );
    }

    return successEnvelope(build, getRequestId(request));
  });

  app.post("/api/projects/:projectId/builds", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;

    const idempotencyKey = getRequiredIdempotencyKey(request, reply);
    if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
    const replay = getIdempotentResponse<unknown>(cacheKey);
    if (replay) return reply.status(replay.statusCode).send(replay.body);

    const parsedBody = createBuildBodySchema.safeParse(request.body);
    if (!parsedBody.success || !parsedBody.data.goal?.trim()) {
      return reply.status(400).send(
        errorEnvelope(
          "BUILD_VALIDATION_FAILED",
          "goal is required to create a build.",
          getRequestId(request),
        ),
      );
    }

    const project = findProject(params.projectId);
    const contextSelection = parsedBody.data.autoSelectContext === false && parsedBody.data.contextPackId
      ? {
          primaryContextPackId: parsedBody.data.contextPackId,
          selectedContextPackIds: [parsedBody.data.contextPackId],
          decisionSummary: `Explicit context pack '${parsedBody.data.contextPackId}' was supplied for this build.`,
        }
      : selectContextPacks(
          params.projectId,
          listContextPacksForProject(params.projectId),
          {
            mode: parsedBody.data.agent === "codex" ? "codex" : "validation",
            intent: parsedBody.data.selectionIntent?.trim() || parsedBody.data.goal,
            targetType: "build",
            maxPacks: 3,
          },
          project?.activeContextPackId,
        );

    const body = successEnvelope(
      createBuild(params.projectId, {
        ...parsedBody.data,
        goal: parsedBody.data.goal,
        contextPackId: parsedBody.data.contextPackId ?? contextSelection.primaryContextPackId,
        selectedContextPackIds: contextSelection.selectedContextPackIds,
        contextSelectionSummary: contextSelection.decisionSummary,
      }),
      getRequestId(request),
    );
    setIdempotentResponse(cacheKey, { statusCode: 201, body });
    return reply.status(201).send(body);
  });
};
