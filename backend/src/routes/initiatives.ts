import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import {
  createFeatureCandidatesForInitiative,
  createInitiativeForProject,
  getInitiativeForProject,
  listInitiativesForProject,
  updateInitiativeForProject,
} from "../repositories/initiativesRepository.js";
import { approveFeatureDelivery, createFeatureDelivery, getFeatureDelivery, listFeatureDeliveries, rejectFeatureDelivery, updateFeatureDelivery } from "../repositories/featureDeliveryRepository.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

type InitiativeRouteOptions = { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"] };
const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-]+$/);
const projectParamsSchema = z.object({ projectId: idSchema });
const initiativeParamsSchema = z.object({ projectId: idSchema, initiativeId: idSchema });
const initiativeStatusSchema = z.enum(["proposed", "planned", "active", "complete", "paused"]);
const initiativePrioritySchema = z.enum(["critical", "important", "normal", "low"]);
const createInitiativeBodySchema = z.object({
  title: z.string().min(3).max(160),
  intent: z.string().min(8).max(4000),
  priority: initiativePrioritySchema.optional(),
  status: initiativeStatusSchema.optional(),
  confidence: z.number().int().min(0).max(100).optional(),
  featureIds: z.array(z.string()).optional(),
  sourceType: z.string().max(80).optional(),
});
const updateInitiativeBodySchema = createInitiativeBodySchema.partial().extend({
  approvalState: z.enum(["pending", "approved", "rejected"]).optional(),
});
const featureDeliveryBodySchema = z.object({
  title: z.string().min(3).max(160), intent: z.string().min(8).max(4000), priority: initiativePrioritySchema.optional(),
  problem: z.string().min(8).max(8000), desiredOutcome: z.string().min(8).max(8000), users: z.array(z.string().min(1).max(300)).max(30).optional(),
  goals: z.array(z.string().min(1).max(1000)).min(1).max(50), nonGoals: z.array(z.string().min(1).max(1000)).max(50).optional(),
  acceptanceCriteria: z.array(z.string().min(1).max(1000)).min(1).max(100), implementationPlan: z.array(z.string().min(1).max(2000)).min(1).max(100),
  risks: z.array(z.string().min(1).max(1000)).max(50).optional(), validationCommands: z.array(z.string().min(1).max(500)).min(1).max(30),
});
const rejectDeliveryBodySchema = z.object({ reason: z.string().trim().max(2000).optional() });
const sendValidationError = (request: FastifyRequest, reply: FastifyReply, validation: z.ZodIssue[]) => reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "Request validation failed", getRequestId(request), validation.map((issue) => ({ field: issue.path.join("."), message: issue.message, code: issue.code }))));
const parseParams = <TSchema extends z.ZodTypeAny>(schema: TSchema, request: FastifyRequest, reply: FastifyReply): z.output<TSchema> | undefined => { const parsed = schema.safeParse(request.params); if (!parsed.success) { sendValidationError(request, reply, parsed.error.issues); return undefined; } return parsed.data; };
const parseBody = <TSchema extends z.ZodTypeAny>(schema: TSchema, request: FastifyRequest, reply: FastifyReply): z.output<TSchema> | undefined => { const parsed = schema.safeParse(request.body ?? {}); if (!parsed.success) { sendValidationError(request, reply, parsed.error.issues); return undefined; } return parsed.data; };
const requireDatabase = (dataSource: InitiativeRouteOptions["dataSource"], request: FastifyRequest, reply: FastifyReply) => {
  if (dataSource === "database") return false;
  reply.status(501).send(errorEnvelope("DATABASE_MODE_REQUIRED", "Initiative persistence is only available when PROJECTBRAIN_DATA_SOURCE=database.", getRequestId(request)));
  return true;
};

export const registerInitiativeRoutes = async (app: FastifyInstance, options: InitiativeRouteOptions = {}) => {
  const dataSource = options.dataSource ?? "fixture";

  app.get("/api/projects/:projectId/initiatives", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    return successEnvelope({ items: await listInitiativesForProject(params.projectId) }, getRequestId(request));
  });

  app.post("/api/projects/:projectId/initiatives", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    const body = parseBody(createInitiativeBodySchema, request, reply); if (!body) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    return reply.status(201).send(successEnvelope(await createInitiativeForProject(params.projectId, body), getRequestId(request)));
  });

  app.get("/api/projects/:projectId/initiatives/:initiativeId", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const initiative = await getInitiativeForProject(params.projectId, params.initiativeId);
    if (!initiative) return reply.status(404).send(errorEnvelope("INITIATIVE_NOT_FOUND", "Initiative not found.", getRequestId(request)));
    if (initiative.sourceType === "chatgpt_feature_delivery") {
      try {
        const delivery = await getFeatureDelivery(params.projectId, params.initiativeId);
        return successEnvelope({ ...initiative, approvalState: delivery.approvalState, metadata: delivery.spec }, getRequestId(request));
      } catch { /* Preserve the initiative even if legacy data has no delivery plan. */ }
    }
    return successEnvelope(initiative, getRequestId(request));
  });

  app.patch("/api/projects/:projectId/initiatives/:initiativeId", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    const body = parseBody(updateInitiativeBodySchema, request, reply); if (!body) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const initiative = await updateInitiativeForProject(params.projectId, params.initiativeId, body);
    if (!initiative) return reply.status(404).send(errorEnvelope("INITIATIVE_NOT_FOUND", "Initiative not found.", getRequestId(request)));
    return successEnvelope(initiative, getRequestId(request));
  });

  app.post("/api/projects/:projectId/initiatives/:initiativeId/feature-candidates", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const result = await createFeatureCandidatesForInitiative(params.projectId, params.initiativeId);
    if (!result) return reply.status(404).send(errorEnvelope("INITIATIVE_NOT_FOUND", "Initiative not found.", getRequestId(request)));
    return reply.status(201).send(successEnvelope(result, getRequestId(request)));
  });

  app.get("/api/projects/:projectId/feature-deliveries", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    return successEnvelope({ items: await listFeatureDeliveries(params.projectId) }, getRequestId(request));
  });

  app.post("/api/projects/:projectId/feature-deliveries", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply); if (!params) return reply;
    const body = parseBody(featureDeliveryBodySchema, request, reply); if (!body) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    return reply.status(201).send(successEnvelope(await createFeatureDelivery(params.projectId, body, request.authUser?.username ?? "owner"), getRequestId(request)));
  });

  app.get("/api/projects/:projectId/feature-deliveries/:initiativeId", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await getFeatureDelivery(params.projectId, params.initiativeId), getRequestId(request)); }
    catch { return reply.status(404).send(errorEnvelope("FEATURE_DELIVERY_NOT_FOUND", "Feature delivery not found.", getRequestId(request))); }
  });

  app.patch("/api/projects/:projectId/feature-deliveries/:initiativeId", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    const body = parseBody(featureDeliveryBodySchema.partial(), request, reply); if (!body) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await updateFeatureDelivery(params.projectId, params.initiativeId, body, request.authUser?.username ?? "owner"), getRequestId(request)); }
    catch (error) {
      const code = error instanceof Error ? error.message : "FEATURE_DELIVERY_UPDATE_FAILED";
      return reply.status(code === "FEATURE_DELIVERY_PLAN_LOCKED" ? 409 : 404).send(errorEnvelope(code, code === "FEATURE_DELIVERY_PLAN_LOCKED" ? "An active delivery plan can no longer be edited." : "Feature delivery not found.", getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/feature-deliveries/:initiativeId/approve", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await approveFeatureDelivery(params.projectId, params.initiativeId, request.authUser?.username ?? "owner"), getRequestId(request)); }
    catch (error) {
      const code = error instanceof Error ? error.message : "FEATURE_DELIVERY_APPROVAL_FAILED";
      return reply.status(code === "FEATURE_DELIVERY_PLAN_INCOMPLETE" ? 400 : 404).send(errorEnvelope(code, code === "FEATURE_DELIVERY_PLAN_INCOMPLETE" ? "The plan needs goals, acceptance criteria, implementation steps and validation commands." : "Feature delivery not found.", getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/feature-deliveries/:initiativeId/reject", async (request, reply) => {
    const params = parseParams(initiativeParamsSchema, request, reply); if (!params) return reply;
    const body = parseBody(rejectDeliveryBodySchema, request, reply); if (!body) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await rejectFeatureDelivery(params.projectId, params.initiativeId, request.authUser?.username ?? "owner", body.reason), getRequestId(request)); }
    catch (error) {
      const code = error instanceof Error ? error.message : "FEATURE_DELIVERY_REJECTION_FAILED";
      return reply.status(code === "FEATURE_DELIVERY_REJECTION_LOCKED" ? 409 : 404).send(errorEnvelope(code, code === "FEATURE_DELIVERY_REJECTION_LOCKED" ? "An active delivery can no longer be rejected." : "Feature delivery not found.", getRequestId(request)));
    }
  });
};
