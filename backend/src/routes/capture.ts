import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  applyCaptureFilters,
  classifyCaptureItem,
  createCaptureItem,
  findCaptureItem,
  listCaptureItemsForProject,
  markCaptureItemInReview,
} from "../fixtures/captureFixtures.js";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import type { AppEnv } from "../config/env.js";
import { createReviewItemFromCapture } from "../fixtures/reviewQueueFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  CaptureClassificationType,
  CaptureItemListFilters,
  CaptureItemStatus,
  CaptureItemType,
  ReviewMutationResponseDto,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import {
  classifyCaptureItemInDatabase,
  createCaptureItemInDatabase,
  getCaptureItemFromDatabase,
  listCaptureItemsFromDatabase,
} from "../repositories/captureRepository.js";
import { sendCaptureItemToReviewInDatabase } from "../repositories/reviewQueueRepository.js";
import {
  getIdempotencyKey,
  getDurableIdempotentResponse,
  setDurableIdempotentResponse,
} from "../utils/idempotency.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-_]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const captureParamsSchema = z.object({
  projectId: idSchema,
  captureItemId: idSchema,
});
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});
const captureQuerySchema = paginationQuerySchema.extend({
  status: z.string().optional(),
  type: z.string().optional(),
  source: z.string().optional(),
  confidence: z.coerce.number().optional(),
  classificationType: z.string().optional(),
});
const captureTypes = [
  "note",
  "idea",
  "bug",
  "build_summary",
  "codex_output",
  "chatgpt_output",
  "error_log",
  "docs_snippet",
] as const;
const captureBodySchema = z.object({
  type: z.enum(captureTypes).optional(),
  content: z.string().optional(),
  source: z.string().optional(),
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
  query: z.output<typeof captureQuerySchema>,
): CaptureItemListFilters => ({
  ...(query.status ? { status: splitCsv(query.status) as CaptureItemStatus[] } : {}),
  ...(query.type ? { type: splitCsv(query.type) as CaptureItemType[] } : {}),
  ...(query.source ? { source: splitCsv(query.source) } : {}),
  ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
  ...(query.classificationType
    ? {
        classificationType: splitCsv(
          query.classificationType,
        ) as CaptureClassificationType[],
      }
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

const sendCaptureNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  captureItemId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "CAPTURE_ITEM_NOT_FOUND",
      `Capture item '${captureItemId}' was not found.`,
      getRequestId(request),
    ),
  );

type CaptureRoutesOptions = {
  dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
};

export const registerCaptureRoutes = async (
  app: FastifyInstance,
  options: CaptureRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";
  app.get("/api/projects/:projectId/capture-items", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const query = parseQuery(captureQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);

    if (useDatabase) {
      const result = await listCaptureItemsFromDatabase(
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
      applyCaptureFilters(listCaptureItemsForProject(params.projectId), filters),
      query.sort,
    );

    return successEnvelope(
      paginate(items, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/capture-items/:captureItemId",
    async (request, reply) => {
      const params = parseParams(captureParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      const item = useDatabase
        ? await getCaptureItemFromDatabase(params.projectId, params.captureItemId)
        : findCaptureItem(params.projectId, params.captureItemId);
      if (!item) return sendCaptureNotFound(request, reply, params.captureItemId);
      return successEnvelope(item, getRequestId(request));
    },
  );

  app.post("/api/projects/:projectId/capture-items", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
    const idempotencyKey = getRequiredIdempotencyKey(request, reply);
    if (!idempotencyKey) return reply;
    const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
    const replay = await getDurableIdempotentResponse<unknown>(cacheKey, useDatabase);
    if (replay) return reply.status(replay.statusCode).send(replay.body);

    const parsedBody = captureBodySchema.safeParse(request.body);
    if (
      !parsedBody.success ||
      !parsedBody.data.type ||
      !parsedBody.data.content?.trim()
    ) {
      return reply.status(400).send(
        errorEnvelope(
          "CAPTURE_VALIDATION_FAILED",
          "type and content are required to create a capture item.",
          getRequestId(request),
        ),
      );
    }

    const created = useDatabase
      ? await createCaptureItemInDatabase(params.projectId, {
          type: parsedBody.data.type,
          content: parsedBody.data.content,
          source: parsedBody.data.source,
        })
      : createCaptureItem(params.projectId, {
          type: parsedBody.data.type,
          content: parsedBody.data.content,
          source: parsedBody.data.source,
        });
    if (!created) {
      return reply.status(404).send(
        errorEnvelope(
          "PROJECT_NOT_FOUND",
          `Project '${params.projectId}' was not found.`,
          getRequestId(request),
        ),
      );
    }
    const body = successEnvelope(created, getRequestId(request));
    await setDurableIdempotentResponse(cacheKey, { statusCode: 201, body }, useDatabase);
    return reply.status(201).send(body);
  });

  app.patch(
    "/api/projects/:projectId/capture-items/:captureItemId/classify",
    async (request, reply) => {
      const params = parseParams(captureParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      const idempotencyKey = getRequiredIdempotencyKey(request, reply);
      if (!idempotencyKey) return reply;
      const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
      const replay = await getDurableIdempotentResponse<unknown>(cacheKey, useDatabase);
      if (replay) return reply.status(replay.statusCode).send(replay.body);

      const classification = useDatabase
        ? await classifyCaptureItemInDatabase(params.projectId, params.captureItemId)
        : classifyCaptureItem(
            params.projectId,
            params.captureItemId,
          );
      if (!classification) {
        return sendCaptureNotFound(request, reply, params.captureItemId);
      }
      if (classification === "CAPTURE_ALREADY_IN_REVIEW") {
        return reply.status(409).send(errorEnvelope(
          "CAPTURE_ALREADY_IN_REVIEW",
          "A capture that is already in review can no longer be reclassified.",
          getRequestId(request),
        ));
      }

      const body = successEnvelope(classification, getRequestId(request));
      await setDurableIdempotentResponse(cacheKey, { statusCode: 200, body }, useDatabase);
      return reply.status(200).send(body);
    },
  );

  app.post(
    "/api/projects/:projectId/capture-items/:captureItemId/send-to-review",
    async (request, reply) => {
      const params = parseParams(captureParamsSchema, request, reply);
      if (!params) return reply;
      if (!useDatabase && !ensureProject(request, reply, params.projectId)) return reply;
      const idempotencyKey = getRequiredIdempotencyKey(request, reply);
      if (!idempotencyKey) return reply;
      const cacheKey = getIdempotencyKey(request.method, request.url, idempotencyKey);
      const replay = await getDurableIdempotentResponse<unknown>(cacheKey, useDatabase);
      if (replay) return reply.status(replay.statusCode).send(replay.body);

      const item = useDatabase
        ? await getCaptureItemFromDatabase(params.projectId, params.captureItemId)
        : findCaptureItem(params.projectId, params.captureItemId);
      if (!item) return sendCaptureNotFound(request, reply, params.captureItemId);

      if (!useDatabase && (item.status === "in_review" || item.linkedReviewItemId)) {
        return reply.status(409).send(errorEnvelope(
          "CAPTURE_ALREADY_IN_REVIEW",
          "This capture is already linked to a review item.",
          getRequestId(request),
        ));
      }
      if (!useDatabase && (item.status !== "classified" || !item.classificationType)) {
        return reply.status(409).send(errorEnvelope(
          "CAPTURE_NOT_CLASSIFIED",
          "Classify the capture before sending it to review.",
          getRequestId(request),
        ));
      }

      const reviewItem = useDatabase
        ? await sendCaptureItemToReviewInDatabase(params.projectId, params.captureItemId)
        : createReviewItemFromCapture(item);
      if (!reviewItem) {
        return reply.status(404).send(
          errorEnvelope(
            "PROJECT_NOT_FOUND",
            `Project '${params.projectId}' was not found.`,
            getRequestId(request),
          ),
        );
      }
      if (reviewItem === "CAPTURE_ALREADY_IN_REVIEW") {
        return reply.status(409).send(errorEnvelope(
          "CAPTURE_ALREADY_IN_REVIEW",
          "This capture is already linked to a review item.",
          getRequestId(request),
        ));
      }
      if (reviewItem === "CAPTURE_NOT_CLASSIFIED") {
        return reply.status(409).send(errorEnvelope(
          "CAPTURE_NOT_CLASSIFIED",
          "Classify the capture before sending it to review.",
          getRequestId(request),
        ));
      }
      if (!useDatabase) {
        markCaptureItemInReview(params.projectId, params.captureItemId, reviewItem.id);
      }

      const body = successEnvelope<ReviewMutationResponseDto>(
        {
          success: true,
          message: `Capture item '${params.captureItemId}' sent to review.`,
          updatedEntityId: params.captureItemId,
          createdEntityId: reviewItem.id,
          affectedEntities: [params.captureItemId, reviewItem.id],
        },
        getRequestId(request),
      );
      await setDurableIdempotentResponse(cacheKey, { statusCode: 201, body }, useDatabase);
      return reply.status(201).send(body);
    },
  );
};
