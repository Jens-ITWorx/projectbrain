import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import {
  applySnapshotFilters,
  compareSnapshots,
  createSnapshot,
  findSnapshot,
  listSnapshotsForProject,
} from "../fixtures/snapshotFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type { SnapshotListFilters, SnapshotSourceRun } from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  getIdempotencyKey,
  getIdempotentResponse,
  setIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const snapshotParamsSchema = z.object({
  projectId: idSchema,
  snapshotId: idSchema,
});
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const snapshotQuerySchema = paginationQuerySchema.extend({
  sourceRun: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  containsRisk: z.string().optional(),
});
const createSnapshotBodySchema = z.object({
  sourceRun: z
    .enum(["manual", "import-analysis", "check-run", "build"])
    .optional(),
  summary: z.string().optional(),
  keyRisks: z.array(z.string()).optional(),
});
const compareBodySchema = z.object({
  baseSnapshotId: z.string().optional(),
  targetSnapshotId: z.string().optional(),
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

type SnapshotQuery = z.output<typeof snapshotQuerySchema>;
type PaginationQuery = z.output<typeof paginationQuerySchema>;

const toFilters = (query: SnapshotQuery): SnapshotListFilters => ({
  ...(query.sourceRun
    ? { sourceRun: splitCsv(query.sourceRun) as SnapshotSourceRun[] }
    : {}),
  ...(query.from ? { from: query.from } : {}),
  ...(query.to ? { to: query.to } : {}),
  ...(query.containsRisk ? { containsRisk: query.containsRisk } : {}),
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

const sendSnapshotNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  snapshotId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "SNAPSHOT_NOT_FOUND",
      `Snapshot '${snapshotId}' was not found.`,
      getRequestId(request),
    ),
  );

export const registerSnapshotRoutes = async (app: FastifyInstance) => {
  app.get("/api/projects/:projectId/snapshots", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(snapshotQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);
    const snapshots = sortByField(
      applySnapshotFilters(listSnapshotsForProject(params.projectId), filters),
      query.sort,
    );
    return successEnvelope(
      paginate(snapshots, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.post("/api/projects/:projectId/snapshots", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply);
    if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
    const replay = getIdempotentResponse<unknown>(cacheKey);
    if (replay) return reply.status(replay.statusCode).send(replay.body);

    const parsedBody = createSnapshotBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      return reply.status(400).send(
        errorEnvelope(
          "SNAPSHOT_VALIDATION_FAILED",
          "Snapshot request body is invalid.",
          getRequestId(request),
        ),
      );
    }

    const body = successEnvelope(
      createSnapshot(params.projectId, parsedBody.data),
      getRequestId(request),
    );
    setIdempotentResponse(cacheKey, { statusCode: 201, body });
    return reply.status(201).send(body);
  });

  app.post("/api/projects/:projectId/snapshots/compare", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!ensureProject(request, reply, params.projectId)) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply);
    if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
    const replay = getIdempotentResponse<unknown>(cacheKey);
    if (replay) return reply.status(replay.statusCode).send(replay.body);

    const parsedBody = compareBodySchema.safeParse(request.body);
    if (
      !parsedBody.success ||
      !parsedBody.data.baseSnapshotId?.trim() ||
      !parsedBody.data.targetSnapshotId?.trim()
    ) {
      return reply.status(400).send(
        errorEnvelope(
          "SNAPSHOT_COMPARE_FAILED",
          "baseSnapshotId and targetSnapshotId are required.",
          getRequestId(request),
        ),
      );
    }

    const comparison = compareSnapshots(
      params.projectId,
      parsedBody.data.baseSnapshotId,
      parsedBody.data.targetSnapshotId,
    );
    if (!comparison) {
      return reply.status(404).send(
        errorEnvelope(
          "SNAPSHOT_NOT_FOUND",
          "One or both snapshots were not found.",
          getRequestId(request),
        ),
      );
    }

    const body = successEnvelope(comparison, getRequestId(request));
    setIdempotentResponse(cacheKey, { statusCode: 200, body });
    return reply.status(200).send(body);
  });

  app.get(
    "/api/projects/:projectId/snapshots/:snapshotId",
    async (request, reply) => {
      const params = parseParams(snapshotParamsSchema, request, reply);
      if (!params) return reply;
      if (!ensureProject(request, reply, params.projectId)) return reply;
      const snapshot = findSnapshot(params.projectId, params.snapshotId);
      if (!snapshot) return sendSnapshotNotFound(request, reply, params.snapshotId);
      return successEnvelope(snapshot, getRequestId(request));
    },
  );
};
