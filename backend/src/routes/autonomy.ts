import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { autonomyProfileSchema } from "@projectbrain/contracts";
import type { AppEnv } from "../config/env.js";
import { configureAutonomy, getAutonomyState, importAutonomyRoadmap, reorderAutonomyQueue, reportAutonomyWork, resetAutonomyQueueOrder, resumeAutonomy } from "../repositories/autonomyRepository.js";
import { enqueueAutonomyTask } from "../services/autonomyAssignments.js";
import { claimAutonomyWork } from "../services/autonomyRuntimeControl.js";
import { reconcileRepositoryAutonomyRoadmap } from "../services/repositoryAutonomy.js";
import { syncGitSources } from "../services/gitSourceSync.js";
import { reconcileGiteaAutonomyExecution, readReconciledAutonomyState } from "../services/giteaAutonomyExecution.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const idSchema = z.string().min(1).regex(/^[A-Za-z0-9-]+$/);
const paramsSchema = z.object({ projectId: idSchema });
const configSchema = z.object({
  enabled: z.boolean().optional(),
  profile: autonomyProfileSchema.optional(),
  autoBrainstorm: z.boolean().optional(),
  maxBrainstormIterations: z.number().int().min(1).max(10).optional(),
  maxConsecutiveFailures: z.number().int().min(1).max(10).optional(),
  leaseMinutes: z.number().int().min(5).max(120).optional(),
  maxWorkItemsPerRun: z.number().int().min(1).max(20).optional(),
  maxRunMinutes: z.number().int().min(5).max(55).optional(),
  maxRecoveryMinutes: z.number().int().min(15).max(1_440).optional(),
  pauseAfterCurrent: z.boolean().optional(),
  schedulingPolicy: z.enum(["balanced", "downstream-impact"]).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one Auto Mode setting is required.");
const roadmapSchema = z.object({ title: z.string().trim().min(2).max(200).optional(), markdown: z.string().trim().min(3).max(100_000) });
const taskSchema = z.object({ title: z.string().trim().min(2).max(200).optional(), instruction: z.string().trim().min(3).max(1_200) });
const queueOrderSchema = z.object({ itemIds: z.array(idSchema).max(500) });
const claimSchema = z.object({
  runId: z.string().trim().min(1).max(160).optional(),
}).default({});
// A browser caller may provide a scheduled-run identifier, but not the
// identity that owns a durable Auto Mode lease or its audit events.
export const parseAutonomyClaimInput = (input: unknown) => claimSchema.parse(input);
const reportSchema = z.object({
  token: z.string().uuid(),
  outcome: z.enum(["success", "failed", "blocked"]),
  summary: z.string().trim().min(3).max(12_000),
  blockerType: z.enum(["human", "retryable"]).optional(),
  retryAfterMinutes: z.number().int().min(5).max(1_440).optional(),
  deliveryId: z.string().trim().min(1).max(240).optional(),
  discoveredTasks: z.array(z.string().trim().min(2).max(1_000)).max(100).optional(),
  brainstorm: z.object({
    contextSummary: z.string().trim().min(3).max(8_000).optional(),
    ideas: z.array(z.object({ id: z.string().min(1).max(160), title: z.string().min(1).max(300), description: z.string().min(1).max(4_000), score: z.number().min(0).max(100).optional() })).max(50).optional(),
    outcomes: z.array(z.string().min(1).max(2_000)).max(50).optional(),
    selectedIdeaIds: z.array(z.string().min(1).max(160)).max(50).optional(),
    nextActions: z.array(z.string().min(2).max(1_000)).max(100).optional(),
  }).optional(),
});

const sendValidationError = (request: FastifyRequest, reply: FastifyReply, issues: z.ZodIssue[]) =>
  reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "Request validation failed", getRequestId(request), issues.map((issue) => ({ field: issue.path.join("."), message: issue.message, code: issue.code }))));

const params = (request: FastifyRequest, reply: FastifyReply) => {
  const parsed = paramsSchema.safeParse(request.params);
  if (!parsed.success) { sendValidationError(request, reply, parsed.error.issues); return undefined; }
  return parsed.data;
};

const requireDatabase = (dataSource: AppEnv["PROJECTBRAIN_DATA_SOURCE"], request: FastifyRequest, reply: FastifyReply) => {
  if (dataSource === "database") return false;
  reply.status(501).send(errorEnvelope("DATABASE_MODE_REQUIRED", "Auto Mode requires database mode because its roadmap and loop state must be durable.", getRequestId(request)));
  return true;
};

const actorFor = (request: FastifyRequest, fallback = "owner") => request.authUser?.username ?? fallback;

const sendAutonomyError = (request: FastifyRequest, reply: FastifyReply, error: unknown) => {
  const code = error instanceof Error ? error.message : "AUTO_MODE_OPERATION_FAILED";
  const conflictCodes = ["AUTO_MODE_DISABLED", "AUTO_MODE_ROADMAP_REQUIRED", "AUTO_MODE_LEASE_STALE", "AUTO_MODE_LEASE_OWNER_MISMATCH", "AUTO_MODE_ROADMAP_CHANGED", "AUTO_MODE_QUEUE_CHANGED", "AUTO_MODE_CONFLICT", "AUTO_MODE_DELIVERY_REQUIRED", "AUTO_MODE_DELIVERY_NOT_MERGED", "AUTO_MODE_DELIVERY_ALREADY_LINKED"];
  const status = code === "PROJECT_NOT_FOUND" ? 404 : code === "AUTO_MODE_WORK_ACTIVE" || conflictCodes.includes(code) ? 409 : 400;
  const messages: Record<string, string> = {
    PROJECT_NOT_FOUND: "Project not found.",
    AUTO_MODE_DISABLED: "Auto Mode is disabled for this project.",
    AUTO_MODE_WORK_ACTIVE: "Er wordt nog aan deze roadmap gewerkt. Wacht tot de huidige uitvoering klaar is of pauzeer Auto voordat je de roadmap vervangt.",
    AUTO_MODE_ROADMAP_REQUIRED: "Import a roadmap before claiming autonomous work.",
    AUTO_MODE_LEASE_STALE: "This autonomous work lease is no longer active. Claim the current work item again.",
    AUTO_MODE_LEASE_OWNER_MISMATCH: "This autonomous work lease belongs to a different authenticated executor.",
    AUTO_MODE_ROADMAP_CHANGED: "The roadmap changed while this work item was active. Claim a fresh work item.",
    AUTO_MODE_QUEUE_CHANGED: "De wachtrij is intussen gewijzigd. Herlaad de actuele volgorde en probeer opnieuw.",
    AUTO_MODE_CONFLICT: "Auto Mode state changed concurrently. Reload the state and retry the operation.",
    AUTO_MODE_DELIVERY_NOT_MERGED: "Implementation is unfinished. Complete exact-head validation and merge on the canonical Gitea execution branch before reporting success.",
    AUTO_MODE_DELIVERY_REQUIRED: "Implementation success requires reconciled Gitea validated-merge evidence or a backward-compatible ProjectBrain delivery record.",
    AUTO_MODE_DELIVERY_ALREADY_LINKED: "This work item already owns a delivery. Resume it instead of replacing it.",
  };
  return reply.status(status).send(errorEnvelope(code, messages[code] ?? "Auto Mode operation failed.", getRequestId(request)));
};

export const registerAutonomyRoutes = async (app: FastifyInstance, options: { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"]; env?: AppEnv } = {}) => {
  const dataSource = options.dataSource ?? "fixture";
  const env = options.env;

  app.get("/api/projects/:projectId/autonomy", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try {
      if (env) {
        try {
          return successEnvelope(await readReconciledAutonomyState(env, parsed.projectId, "system:autonomy-read"), getRequestId(request));
        } catch (error) {
          request.log.warn({ error }, "Gitea Auto execution reconciliation failed during state read; returning durable controller state");
        }
      }
      return successEnvelope(await getAutonomyState(parsed.projectId), getRequestId(request));
    }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.patch("/api/projects/:projectId/autonomy", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = configSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try {
      let state = await configureAutonomy(parsed.projectId, body.data, actorFor(request));
      if (state.enabled) {
        if (env) {
          try {
            const sourceSync = await syncGitSources(env, { projectId: parsed.projectId });
            if (sourceSync.errors.length) request.log.warn({ errors: sourceSync.errors }, "Auto Mode repository source refresh completed with warnings");
          } catch (error) {
            request.log.warn({ error }, "Auto Mode repository source refresh failed; continuing with durable repository state");
          }
        }
        state = (await reconcileRepositoryAutonomyRoadmap(parsed.projectId, actorFor(request))).state;
      }
      return successEnvelope(state, getRequestId(request));
    }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.put("/api/projects/:projectId/autonomy/queue", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = queueOrderSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try { return successEnvelope(await reorderAutonomyQueue(parsed.projectId, body.data.itemIds, actorFor(request)), getRequestId(request)); }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.delete("/api/projects/:projectId/autonomy/queue", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await resetAutonomyQueueOrder(parsed.projectId, actorFor(request)), getRequestId(request)); }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.post("/api/projects/:projectId/autonomy/roadmap", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = roadmapSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try { return reply.status(201).send(successEnvelope(await importAutonomyRoadmap(parsed.projectId, body.data, actorFor(request)), getRequestId(request))); }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.post("/api/projects/:projectId/autonomy/tasks", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = taskSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try { return reply.status(201).send(successEnvelope(await enqueueAutonomyTask(parsed.projectId, body.data, actorFor(request)), getRequestId(request))); }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.post("/api/projects/:projectId/autonomy/resume", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    try { return successEnvelope(await resumeAutonomy(parsed.projectId, actorFor(request)), getRequestId(request)); }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.post("/api/projects/:projectId/autonomy/claim", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = claimSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try {
      if (env) {
        const beforeClaim = await getAutonomyState(parsed.projectId);
        const shouldRefresh = !body.data.runId || !beforeClaim.runs.some((run) => run.id === body.data.runId);
        if (shouldRefresh) {
          try {
            const sourceSync = await syncGitSources(env, { projectId: parsed.projectId });
            if (sourceSync.errors.length) request.log.warn({ errors: sourceSync.errors }, "Auto Mode repository source refresh completed with warnings");
          } catch (error) {
            request.log.warn({ error }, "Auto Mode repository source refresh failed; continuing with durable repository state");
          }
        }
      }
      if (env) {
        try {
          await reconcileGiteaAutonomyExecution(env, parsed.projectId, "system:autonomy-claim");
        } catch (error) {
          request.log.warn({ error }, "Gitea Auto execution reconciliation failed before claim; continuing with durable controller state");
        }
      }
      return successEnvelope(await claimAutonomyWork(parsed.projectId, actorFor(request, "projectbrain-agent"), body.data.runId), getRequestId(request));
    }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });

  app.post("/api/projects/:projectId/autonomy/report", async (request, reply) => {
    const parsed = params(request, reply); if (!parsed) return reply;
    if (requireDatabase(dataSource, request, reply)) return reply;
    const body = reportSchema.safeParse(request.body ?? {}); if (!body.success) return sendValidationError(request, reply, body.error.issues);
    try {
      if (env) {
        try {
          await reconcileGiteaAutonomyExecution(env, parsed.projectId, "system:autonomy-report");
        } catch (error) {
          request.log.warn({ error }, "Gitea Auto execution reconciliation failed before compatibility report");
        }
      }
      return successEnvelope(await reportAutonomyWork(parsed.projectId, body.data, actorFor(request, "projectbrain-agent")), getRequestId(request));
    }
    catch (error) { return sendAutonomyError(request, reply, error); }
  });
};
