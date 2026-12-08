import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import {
  applyContextPackFilters,
  createContextPack,
  findContextPack,
  findContextPackSummary,
  listContextPacksForProject,
} from "../fixtures/contextPackFixtures.js";
import {
  createContextPackForProject as createDatabaseContextPack,
  getContextPackBySlugOrId as getDatabaseContextPackBySlugOrId,
  getContextPackSummaryBySlugOrId as getDatabaseContextPackSummaryBySlugOrId,
  listContextPacksForProject as listDatabaseContextPacksForProject,
  projectExists as databaseProjectExists,
} from "../repositories/contextPacksRepository.js";
import { getProjectBySlugOrId as getDatabaseProjectBySlugOrId } from "../repositories/projectsRepository.js";
import { selectContextPacks } from "../services/contextPackSelector.js";
import { paginate, type PaginationInput } from "../fixtures/featureFixtures.js";
import { findFeature } from "../fixtures/featureFixtures.js";
import { getFeatureBySlugOrId as getDatabaseFeatureBySlugOrId } from "../repositories/featuresRepository.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import type {
  ContextPackCategory,
  ContextPackGeneratedBy,
  ContextPackListFilters,
} from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);

const projectParamsSchema = z.object({
  projectId: idSchema,
});

const contextPackParamsSchema = z.object({
  projectId: idSchema,
  contextPackId: idSchema,
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});

const contextPackQuerySchema = paginationQuerySchema.extend({
  category: z.string().optional(),
  generatedBy: z.string().optional(),
  source: z.string().optional(),
  confidence: z.coerce.number().int().min(0).max(100).optional(),
});

const sourceTypeSchema = z.enum([
  "workspace",
  "focus_area",
  "feature",
  "check",
  "manual",
]);

const createContextPackBodySchema = z.object({
  sourceType: z.string().optional(),
  sourceId: z.string().optional(),
  title: z.string().optional(),
  includeDNA: z.boolean().optional(),
  includeFeatures: z.boolean().optional(),
  includeEvidence: z.boolean().optional(),
  includeMemoryRules: z.boolean().optional(),
  includeRisks: z.boolean().optional(),
  includeRegressions: z.boolean().optional(),
  includeArchitecture: z.boolean().optional(),
});

const selectionModeSchema = z.enum(["workspace", "ai", "codex", "documentation", "validation"]);
const selectionTargetTypeSchema = z.enum([
  "project",
  "feature",
  "bug",
  "task",
  "decision",
  "memory-rule",
  "knowledge",
  "documentation",
  "build",
]);

const contextPackSelectionBodySchema = z.object({
  mode: selectionModeSchema.optional().default("workspace"),
  intent: z.string().max(2000).optional(),
  targetType: selectionTargetTypeSchema.optional(),
  targetId: z.string().min(1).max(160).optional(),
  maxPacks: z.coerce.number().int().min(1).max(8).optional().default(3),
  includeUnapproved: z.boolean().optional().default(false),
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

const sendContextPackValidationFailed = (
  request: FastifyRequest,
  reply: FastifyReply,
  message: string,
) =>
  reply.status(400).send(
    errorEnvelope(
      "CONTEXT_PACK_VALIDATION_FAILED",
      message,
      getRequestId(request),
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

const ensureProject = async (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
  useDatabase: boolean,
) => {
  const exists = useDatabase
    ? await databaseProjectExists(projectId)
    : Boolean(findProject(projectId));
  if (!exists) {
    sendProjectNotFound(request, reply, projectId);
    return false;
  }

  return true;
};

const splitCsv = (value: string | undefined): string[] =>
  value
    ?.split(",")
    .map((item) => item.trim())
    .filter(Boolean) ?? [];

const sortByField = <T extends Record<string, unknown>>(
  items: T[],
  sort: string | undefined,
): T[] => {
  if (!sort) return items;
  const [field, direction = "asc"] = sort.split(":");
  if (!field) return items;

  return [...items].sort((left, right) => {
    const leftValue =
      field === "confidence" ? (left.trust as { confidence?: number })?.confidence : left[field];
    const rightValue =
      field === "confidence" ? (right.trust as { confidence?: number })?.confidence : right[field];
    if (leftValue === rightValue) return 0;
    const comparison = String(leftValue ?? "").localeCompare(
      String(rightValue ?? ""),
      undefined,
      { numeric: true },
    );
    return direction === "desc" ? -comparison : comparison;
  });
};

type ContextPackQuery = z.output<typeof contextPackQuerySchema>;
type PaginationQuery = z.output<typeof paginationQuerySchema>;

const toFilters = (query: ContextPackQuery): ContextPackListFilters => ({
  ...(query.category
    ? { category: splitCsv(query.category) as ContextPackCategory[] }
    : {}),
  ...(query.generatedBy
    ? { generatedBy: splitCsv(query.generatedBy) as ContextPackGeneratedBy[] }
    : {}),
  ...(query.source
    ? { source: splitCsv(query.source) as ContextPackGeneratedBy[] }
    : {}),
  ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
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

type ContextPackRoutesOptions = {
  dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
};

export const registerContextPackRoutes = async (
  app: FastifyInstance,
  options: ContextPackRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";
  app.get("/api/projects/:projectId/context-packs", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, useDatabase))) return reply;

    const query = parseQuery(contextPackQuerySchema, request, reply);
    if (!query) return reply;

    const filters = toFilters(query);
    const contextPacks = useDatabase
      ? await listDatabaseContextPacksForProject(params.projectId)
      : listContextPacksForProject(params.projectId);
    if (!contextPacks) return sendProjectNotFound(request, reply, params.projectId);

    const filteredContextPacks = sortByField(
      applyContextPackFilters(contextPacks, filters),
      query.sort,
    );

    return successEnvelope(
      paginate(filteredContextPacks, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });


  app.post("/api/projects/:projectId/context-packs/select", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, useDatabase))) return reply;

    const parsedBody = contextPackSelectionBodySchema.safeParse(request.body ?? {});
    if (!parsedBody.success) {
      return sendValidationError(request, reply, parsedBody.error.issues);
    }

    const [contextPacks, project] = await Promise.all([
      useDatabase
        ? listDatabaseContextPacksForProject(params.projectId)
        : Promise.resolve(listContextPacksForProject(params.projectId)),
      useDatabase
        ? getDatabaseProjectBySlugOrId(params.projectId)
        : Promise.resolve(findProject(params.projectId)),
    ]);

    const activeContextPackId = project?.activeContextPackId ?? project?.workspaceState?.activeContextPackId;
    const selection = selectContextPacks(
      params.projectId,
      contextPacks ?? [],
      parsedBody.data,
      activeContextPackId,
    );

    return successEnvelope(selection, getRequestId(request));
  });

  app.get(
    "/api/projects/:projectId/context-packs/:contextPackId/summary",
    async (request, reply) => {
      const params = parseParams(contextPackParamsSchema, request, reply);
      if (!params) return reply;
      if (!(await ensureProject(request, reply, params.projectId, useDatabase))) return reply;

      const contextPack = useDatabase
        ? await getDatabaseContextPackSummaryBySlugOrId(params.projectId, params.contextPackId)
        : findContextPackSummary(
            params.projectId,
            params.contextPackId,
          );
      if (!contextPack) {
        return reply.status(404).send(
          errorEnvelope(
            "CONTEXT_PACK_NOT_FOUND",
            `Context pack '${params.contextPackId}' was not found.`,
            getRequestId(request),
          ),
        );
      }

      return successEnvelope(contextPack, getRequestId(request));
    },
  );

  app.get(
    "/api/projects/:projectId/context-packs/:contextPackId",
    async (request, reply) => {
      const params = parseParams(contextPackParamsSchema, request, reply);
      if (!params) return reply;
      if (!(await ensureProject(request, reply, params.projectId, useDatabase))) return reply;

      const contextPack = useDatabase
        ? await getDatabaseContextPackBySlugOrId(params.projectId, params.contextPackId)
        : findContextPack(params.projectId, params.contextPackId);
      if (!contextPack) {
        return reply.status(404).send(
          errorEnvelope(
            "CONTEXT_PACK_NOT_FOUND",
            `Context pack '${params.contextPackId}' was not found.`,
            getRequestId(request),
          ),
        );
      }

      return successEnvelope(contextPack, getRequestId(request));
    },
  );

  app.post("/api/projects/:projectId/context-packs", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, useDatabase))) return reply;

    const parsedBody = createContextPackBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendContextPackValidationFailed(
        request,
        reply,
        "Context pack request body is invalid.",
      );
    }

    const parsedSourceType = sourceTypeSchema.safeParse(parsedBody.data.sourceType);
    if (!parsedSourceType.success) {
      return sendContextPackValidationFailed(
        request,
        reply,
        "sourceType must be one of workspace, focus_area, feature, check, or manual.",
      );
    }

    if (
      parsedSourceType.data === "feature" &&
      (!parsedBody.data.sourceId ||
        !(useDatabase
          ? await getDatabaseFeatureBySlugOrId(params.projectId, parsedBody.data.sourceId)
          : findFeature(params.projectId, parsedBody.data.sourceId)))
    ) {
      return sendContextPackValidationFailed(
        request,
        reply,
        "sourceId must reference an existing feature when sourceType is feature.",
      );
    }

    const contextPack = useDatabase
      ? await createDatabaseContextPack(params.projectId, {
          ...parsedBody.data,
          sourceType: parsedSourceType.data,
        })
      : createContextPack(params.projectId, {
          ...parsedBody.data,
          sourceType: parsedSourceType.data,
        });

    return reply
      .status(201)
      .send(successEnvelope(contextPack, getRequestId(request)));
  });
};
