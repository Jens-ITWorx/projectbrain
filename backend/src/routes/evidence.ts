import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import {
  findEvidence,
  findFeature,
  listEvidenceForFeature as listFixtureEvidenceForFeature,
  listEvidenceForProject as listFixtureEvidenceForProject,
  paginate,
  type PaginationInput,
} from "../fixtures/featureFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import {
  getFeatureBySlugOrId,
  projectExists as databaseFeatureProjectExists,
} from "../repositories/featuresRepository.js";
import {
  getEvidenceBySlugOrId,
  listEvidenceForFeature as listDatabaseEvidenceForFeature,
  listEvidenceForProject as listDatabaseEvidenceForProject,
  projectExists as databaseEvidenceProjectExists,
} from "../repositories/evidenceRepository.js";
import type { EvidenceDto, EvidenceType } from "../types/api.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);

const projectParamsSchema = z.object({
  projectId: idSchema,
});

const featureParamsSchema = z.object({
  projectId: idSchema,
  featureId: idSchema,
});

const evidenceParamsSchema = z.object({
  projectId: idSchema,
  evidenceId: idSchema,
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
  cursor: z.string().optional(),
  sort: z.string().optional(),
});

const evidenceQuerySchema = paginationQuerySchema.extend({
  type: z.string().optional(),
  featureId: idSchema.optional(),
  confidence: z.coerce.number().int().min(0).max(100).optional(),
  search: z.string().optional(),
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

type EvidenceQuery = z.output<typeof evidenceQuerySchema>;
type PaginationQuery = z.output<typeof paginationQuerySchema>;

const applyEvidenceFilters = (
  evidenceItems: EvidenceDto[],
  query: EvidenceQuery,
): EvidenceDto[] => {
  const types = splitCsv(query.type) as EvidenceType[];
  const normalizedSearch = query.search?.trim().toLowerCase();

  return evidenceItems.filter((evidence) => {
    if (types.length > 0 && !types.includes(evidence.type)) return false;
    if (
      query.featureId !== undefined &&
      !evidence.featureIds.includes(query.featureId)
    ) {
      return false;
    }
    if (
      query.confidence !== undefined &&
      evidence.confidence !== query.confidence
    ) {
      return false;
    }
    if (
      normalizedSearch &&
      !`${evidence.source} ${evidence.reason} ${evidence.linkedEntity.label}`
        .toLowerCase()
        .includes(normalizedSearch)
    ) {
      return false;
    }
    return true;
  });
};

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

const ensureProject = async (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
  useDatabase: boolean,
) => {
  const exists = useDatabase
    ? await databaseEvidenceProjectExists(projectId)
    : Boolean(findProject(projectId));

  if (!exists) {
    sendProjectNotFound(request, reply, projectId);
    return false;
  }

  return true;
};

type EvidenceRoutesOptions = {
  dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
};

export const registerEvidenceRoutes = async (
  app: FastifyInstance,
  options: EvidenceRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";

  app.get(
    "/api/projects/:projectId/features/:featureId/evidence",
    async (request, reply) => {
      const params = parseParams(featureParamsSchema, request, reply);
      if (!params) return reply;
      if (!(await ensureProject(request, reply, params.projectId, useDatabase))) {
        return reply;
      }

      const feature = useDatabase
        ? await getFeatureBySlugOrId(params.projectId, params.featureId)
        : findFeature(params.projectId, params.featureId);
      if (!feature) {
        return reply.status(404).send(
          errorEnvelope(
            "FEATURE_NOT_FOUND",
            `Feature '${params.featureId}' was not found.`,
            getRequestId(request),
          ),
        );
      }

      const evidence = useDatabase
        ? await listDatabaseEvidenceForFeature(params.projectId, params.featureId)
        : listFixtureEvidenceForFeature(params.projectId, params.featureId);

      return successEnvelope(evidence ?? [], getRequestId(request));
    },
  );

  app.get("/api/projects/:projectId/evidence", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;
    if (!(await ensureProject(request, reply, params.projectId, useDatabase))) {
      return reply;
    }

    const query = parseQuery(evidenceQuerySchema, request, reply);
    if (!query) return reply;

    const filters = {
      ...(query.type ? { type: splitCsv(query.type) } : {}),
      ...(query.featureId ? { featureId: query.featureId } : {}),
      ...(query.confidence !== undefined ? { confidence: query.confidence } : {}),
      ...(query.search ? { search: query.search } : {}),
      ...(query.cursor ? { cursor: query.cursor } : {}),
    };
    const sourceEvidence = useDatabase
      ? await listDatabaseEvidenceForProject(params.projectId)
      : listFixtureEvidenceForProject(params.projectId);
    const filteredEvidence = sortByField(
      applyEvidenceFilters(sourceEvidence ?? [], query),
      query.sort,
    );

    return successEnvelope(
      paginate(filteredEvidence, toPaginationInput(query, filters)),
      getRequestId(request),
    );
  });

  app.get(
    "/api/projects/:projectId/evidence/:evidenceId",
    async (request, reply) => {
      const params = parseParams(evidenceParamsSchema, request, reply);
      if (!params) return reply;
      if (!(await ensureProject(request, reply, params.projectId, useDatabase))) {
        return reply;
      }

      const evidence = useDatabase
        ? await getEvidenceBySlugOrId(params.projectId, params.evidenceId)
        : findEvidence(params.projectId, params.evidenceId);
      if (!evidence) {
        return reply.status(404).send(
          errorEnvelope(
            "EVIDENCE_NOT_FOUND",
            `Evidence '${params.evidenceId}' was not found.`,
            getRequestId(request),
          ),
        );
      }

      return successEnvelope(evidence, getRequestId(request));
    },
  );
};
