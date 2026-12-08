import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import type { AppEnv } from "../config/env.js";
import {
  applyReviewAction,
  applyReviewQueueFilters,
  convertReviewItem,
  findReviewItem,
  listReviewItemsForProject,
  mergeReviewItem,
  updateReviewItem,
} from "../fixtures/reviewQueueFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  EvidenceStrength,
  ReviewQueueConvertTarget,
  ReviewQueueItemType,
  ReviewQueueListFilters,
  ReviewQueuePriority,
  ReviewQueueStatus,
  VerificationState,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  applyReviewActionInDatabase,
  convertReviewItemInDatabase,
  getReviewItemFromDatabase,
  listReviewItemsFromDatabase,
  mergeReviewItemInDatabase,
  updateReviewItemInDatabase,
} from "../repositories/reviewQueueRepository.js";
import { syncBlueprintReviewAction } from "../repositories/blueprintsRepository.js";
import { syncBrainstormReviewAction } from "../repositories/brainstormRepository.js";
import { syncInitiativeReviewAction } from "../repositories/initiativesRepository.js";
import { findFeature } from "../fixtures/featureFixtures.js";
import { findMemoryRule } from "../fixtures/memoryRuleFixtures.js";
import { findKnowledge } from "../fixtures/knowledgeFixtures.js";
import { findContextPack } from "../fixtures/contextPackFixtures.js";
import {
  getIdempotencyKey,
  getDurableIdempotentResponse,
  setDurableIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-_]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const reviewParamsSchema = z.object({ projectId: idSchema, reviewItemId: idSchema });
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const reviewQuerySchema = paginationQuerySchema.extend({
  priority: z.string().optional(),
  type: z.string().optional(),
  status: z.string().optional(),
  source: z.string().optional(),
  confidence: z.coerce.number().optional(),
  evidenceStrength: z.string().optional(),
  verificationState: z.string().optional(),
});
const priorities = ["critical", "important", "normal", "low"] as const;
const convertTargets = [
  "feature",
  "bug",
  "task",
  "memory_rule",
  "decision",
  "knowledge",
  "assumption",
  "open_question",
  "risk",
  "documentation_update",
] as const;
const updateBodySchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  priority: z.enum(priorities).optional(),
  notes: z.string().optional(),
}).strict();
const actionBodySchema = z.object({
  notes: z.string().optional(),
  reason: z.string().optional(),
  targetEntityId: z.string().optional(),
  target: z.enum(convertTargets).optional(),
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

const toFilters = (
  query: z.output<typeof reviewQuerySchema>,
): ReviewQueueListFilters => ({
  ...(query.priority
    ? { priority: splitCsv(query.priority) as ReviewQueuePriority[] }
    : {}),
  ...(query.type ? { type: splitCsv(query.type) as ReviewQueueItemType[] } : {}),
  ...(query.status
    ? { status: splitCsv(query.status) as ReviewQueueStatus[] }
    : {}),
  ...(query.source ? { source: splitCsv(query.source) } : {}),
  ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
  ...(query.evidenceStrength
    ? { evidenceStrength: splitCsv(query.evidenceStrength) as EvidenceStrength[] }
    : {}),
  ...(query.verificationState
    ? { verificationState: splitCsv(query.verificationState) as VerificationState[] }
    : {}),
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

const sendReviewNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  reviewItemId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "REVIEW_ITEM_NOT_FOUND",
      `Review item '${reviewItemId}' was not found.`,
      getRequestId(request),
    ),
  );

const sendAlreadyDecided = (request: FastifyRequest, reply: FastifyReply) =>
  reply.status(409).send(
    errorEnvelope(
      "REVIEW_ALREADY_DECIDED",
      "This review item already has a final decision and can no longer be changed.",
      getRequestId(request),
    ),
  );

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

type ReviewQueueRoutesOptions = {
  dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
};

export const registerReviewQueueRoutes = async (
  app: FastifyInstance,
  options: ReviewQueueRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";
  app.get("/api/projects/:projectId/review-queue", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(reviewQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);

    if (useDatabase) {
      const result = await listReviewItemsFromDatabase(
        params.projectId,
        filters,
        {
          page: query.page,
          pageSize: query.pageSize,
          cursor: query.cursor,
          sort: query.sort,
        },
      );
      if (!result) {
        return reply.status(404).send(
          errorEnvelope(
            "PROJECT_NOT_FOUND",
            `Project '${params.projectId}' was not found.`,
            getRequestId(request),
          ),
        );
      }
      return successEnvelope(result, getRequestId(request));
    }

    const items = sortByField(
      applyReviewQueueFilters(listReviewItemsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(items, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/review-queue/:reviewItemId",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      const item = useDatabase
        ? await getReviewItemFromDatabase(params.projectId, params.reviewItemId)
        : findReviewItem(params.projectId, params.reviewItemId);
      if (!item) return sendReviewNotFound(request, reply, params.reviewItemId);
      return successEnvelope(item, getRequestId(request));
    },
  );

  app.patch(
    "/api/projects/:projectId/review-queue/:reviewItemId",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      await withMutation(request, reply, useDatabase, async (cacheKey) => {
        const parsedBody = updateBodySchema.safeParse(request.body);
        if (
          !parsedBody.success ||
          (parsedBody.data.title !== undefined && !parsedBody.data.title.trim()) ||
          (parsedBody.data.description !== undefined && !parsedBody.data.description.trim())
        ) {
          reply.status(400).send(
            errorEnvelope(
              "VALIDATION_ERROR",
              "Review queue update body is invalid.",
              getRequestId(request),
            ),
          );
          return;
        }
        const item = useDatabase
          ? await updateReviewItemInDatabase(
              params.projectId,
              params.reviewItemId,
              parsedBody.data,
            )
          : updateReviewItem(
              params.projectId,
              params.reviewItemId,
              parsedBody.data,
            );
        if (!item) {
          sendReviewNotFound(request, reply, params.reviewItemId);
          return;
        }
        if (item === "REVIEW_ALREADY_DECIDED") {
          sendAlreadyDecided(request, reply);
          return;
        }
        const body = successEnvelope(item, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        reply.status(200).send(body);
      });
    },
  );

  app.post(
    "/api/projects/:projectId/review-queue/:reviewItemId/accept",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      await withMutation(request, reply, useDatabase, async (cacheKey) => {
        const parsedBody = actionBodySchema.safeParse(request.body);
        if (!parsedBody.success) {
          sendValidationError(request, reply, parsedBody.error.issues);
          return;
        }
        const result = useDatabase
          ? await applyReviewActionInDatabase(
              params.projectId,
              params.reviewItemId,
              "accept",
              parsedBody.data.notes ?? parsedBody.data.reason,
            )
          : applyReviewAction(
              params.projectId,
              params.reviewItemId,
              "accept",
              parsedBody.data.notes ?? parsedBody.data.reason,
            );
        if (!result) {
          sendReviewNotFound(request, reply, params.reviewItemId);
          return;
        }
        if (result === "REVIEW_ALREADY_DECIDED") {
          sendAlreadyDecided(request, reply);
          return;
        }
        const blueprintSync = useDatabase
          ? await syncBlueprintReviewAction(params.projectId, params.reviewItemId, "accept")
          : undefined;
        const brainstormSync = useDatabase
          ? await syncBrainstormReviewAction(params.projectId, params.reviewItemId, "accept")
          : undefined;
        const initiativeSync = useDatabase
          ? await syncInitiativeReviewAction(params.projectId, params.reviewItemId, "accept")
          : undefined;
        const body = successEnvelope({ ...result, ...(blueprintSync ? { blueprintSync } : {}), ...(brainstormSync ? { brainstormSync } : {}), ...(initiativeSync ? { initiativeSync } : {}) }, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        reply.status(200).send(body);
      });
    },
  );

  app.post(
    "/api/projects/:projectId/review-queue/:reviewItemId/reject",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      await withMutation(request, reply, useDatabase, async (cacheKey) => {
        const parsedBody = actionBodySchema.safeParse(request.body);
        if (!parsedBody.success) {
          sendValidationError(request, reply, parsedBody.error.issues);
          return;
        }
        const result = useDatabase
          ? await applyReviewActionInDatabase(
              params.projectId,
              params.reviewItemId,
              "reject",
              parsedBody.data.notes ?? parsedBody.data.reason,
            )
          : applyReviewAction(
              params.projectId,
              params.reviewItemId,
              "reject",
              parsedBody.data.notes ?? parsedBody.data.reason,
            );
        if (!result) {
          sendReviewNotFound(request, reply, params.reviewItemId);
          return;
        }
        if (result === "REVIEW_ALREADY_DECIDED") {
          sendAlreadyDecided(request, reply);
          return;
        }
        const blueprintSync = useDatabase
          ? await syncBlueprintReviewAction(params.projectId, params.reviewItemId, "reject")
          : undefined;
        const brainstormSync = useDatabase
          ? await syncBrainstormReviewAction(params.projectId, params.reviewItemId, "reject")
          : undefined;
        const initiativeSync = useDatabase
          ? await syncInitiativeReviewAction(params.projectId, params.reviewItemId, "reject")
          : undefined;
        const body = successEnvelope({ ...result, ...(blueprintSync ? { blueprintSync } : {}), ...(brainstormSync ? { brainstormSync } : {}), ...(initiativeSync ? { initiativeSync } : {}) }, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        reply.status(200).send(body);
      });
    },
  );

  app.post(
    "/api/projects/:projectId/review-queue/:reviewItemId/merge",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      await withMutation(request, reply, useDatabase, async (cacheKey) => {
        const parsedBody = actionBodySchema.safeParse(request.body);
        if (!parsedBody.success) {
          sendValidationError(request, reply, parsedBody.error.issues);
          return;
        }
        if (!parsedBody.data.targetEntityId?.trim()) {
          reply.status(409).send(
            errorEnvelope(
              "REVIEW_ACTION_CONFLICT",
              "targetEntityId is required when merging a review item.",
              getRequestId(request),
            ),
          );
          return;
        }
        if (!useDatabase) {
          const targetId = parsedBody.data.targetEntityId;
          const targetExists = Boolean(
            findFeature(params.projectId, targetId) ||
            findMemoryRule(params.projectId, targetId) ||
            findKnowledge(params.projectId, targetId) ||
            findContextPack(params.projectId, targetId) ||
            findReviewItem(params.projectId, targetId),
          );
          if (!targetExists || targetId === params.reviewItemId) {
            reply.status(409).send(errorEnvelope(
              "REVIEW_TARGET_NOT_FOUND",
              "The merge target must identify an existing entity in this project.",
              getRequestId(request),
            ));
            return;
          }
        }
        const result = useDatabase
          ? await mergeReviewItemInDatabase(
              params.projectId,
              params.reviewItemId,
              parsedBody.data.targetEntityId,
              parsedBody.data.notes ?? parsedBody.data.reason,
            )
          : mergeReviewItem(
              params.projectId,
              params.reviewItemId,
              parsedBody.data.targetEntityId,
              parsedBody.data.notes ?? parsedBody.data.reason,
            );
        if (!result) {
          sendReviewNotFound(request, reply, params.reviewItemId);
          return;
        }
        if (result === "REVIEW_ALREADY_DECIDED") {
          sendAlreadyDecided(request, reply);
          return;
        }
        if (result === "REVIEW_TARGET_NOT_FOUND") {
          reply.status(409).send(errorEnvelope(
            "REVIEW_TARGET_NOT_FOUND",
            "The merge target must identify an existing entity in this project.",
            getRequestId(request),
          ));
          return;
        }
        const body = successEnvelope(result, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        reply.status(200).send(body);
      });
    },
  );

  app.post(
    "/api/projects/:projectId/review-queue/:reviewItemId/convert",
    async (request, reply) => {
      const params = parseParams(reviewParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      await withMutation(request, reply, useDatabase, async (cacheKey) => {
        const parsedBody = actionBodySchema.safeParse(request.body);
        if (!parsedBody.success || !parsedBody.data.target) {
          reply.status(400).send(
            errorEnvelope(
              "REVIEW_ACTION_INVALID",
              "target is required and must be a supported conversion target.",
              getRequestId(request),
            ),
          );
          return;
        }
        if (!useDatabase) {
          reply.status(501).send(errorEnvelope(
            "DATABASE_MODE_REQUIRED",
            "Review conversion is unavailable in fixture mode because no durable artifact can be created.",
            getRequestId(request),
          ));
          return;
        }
        const result = useDatabase
          ? await convertReviewItemInDatabase(
              params.projectId,
              params.reviewItemId,
              parsedBody.data.target as ReviewQueueConvertTarget,
              parsedBody.data.notes ?? parsedBody.data.reason,
            )
          : convertReviewItem(
              params.projectId,
              params.reviewItemId,
              parsedBody.data.target as ReviewQueueConvertTarget,
              parsedBody.data.notes ?? parsedBody.data.reason,
            );
        if (!result) {
          sendReviewNotFound(request, reply, params.reviewItemId);
          return;
        }
        if (result === "REVIEW_ALREADY_DECIDED") {
          sendAlreadyDecided(request, reply);
          return;
        }
        const body = successEnvelope(result, getRequestId(request));
        await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
        reply.status(200).send(body);
      });
    },
  );
};
