import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { FindingSeverity, FindingStatus, IssueSyncMode } from "@prisma/client";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import {
  getFindingAutomationPolicy,
  getRepositoryFinding,
  listRepositoryFindings,
  startFindingInvestigation,
  suppressRepositoryFinding,
  syncFindingIssue,
  updateFindingAutomationPolicy,
} from "../repositories/findingRepository.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const projectParams = z.object({ projectId: z.string().min(1) });
const findingParams = projectParams.extend({ findingId: z.string().min(1) });
const listQuery = z.object({
  status: z.string().optional(), severity: z.string().optional(), cursor: z.string().regex(/^\d+$/).optional(), limit: z.coerce.number().int().min(1).max(50).default(20),
});
const suppressBody = z.object({ reason: z.string().trim().min(3).max(2_000), until: z.string().datetime().optional() });
const policyBody = z.object({
  enabled: z.boolean(), issueSyncMode: z.nativeEnum(IssueSyncMode), minimumSeverity: z.nativeEnum(FindingSeverity),
  minimumOccurrences: z.number().int().min(1).max(20), maxIssuesPerRun: z.number().int().min(1).max(25),
  autoCloseResolved: z.boolean(), autoReopenRegressed: z.boolean(), scheduledAnalysis: z.boolean(), scheduleMinutes: z.number().int().min(60).max(43_200),
});

const ownerOnly = (request: FastifyRequest, reply: FastifyReply) => request.authUser?.role === "owner" ? false : Boolean(reply.status(403).send(errorEnvelope("OWNER_ACCESS_REQUIRED", "Owner access is required for finding mutations.", getRequestId(request))));
const parseCsvEnum = <T extends string>(value: string | undefined, allowed: readonly T[]) => value?.split(",").map((part) => part.trim()).filter((part): part is T => allowed.includes(part as T));
const findingError = (error: unknown, request: FastifyRequest, reply: FastifyReply) => {
  const code = error instanceof Error ? error.message : "FINDING_OPERATION_FAILED";
  const status = code.endsWith("NOT_FOUND") ? 404 : code.includes("WRITE_LINK_REQUIRED") || code.includes("FORBIDDEN") ? 403 : 409;
  return reply.status(status).send(errorEnvelope(code, "The finding operation could not be completed.", getRequestId(request)));
};

const requireProjectFinding = async (projectId: string, findingId: string) => {
  const finding = await getRepositoryFinding(findingId);
  if (!finding.project || ![finding.project.id, finding.project.slug].includes(projectId)) throw new Error("FINDING_NOT_FOUND");
  return finding;
};

export const registerFindingRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  app.get("/api/projects/:projectId/findings", async (request, reply) => {
    const { projectId } = projectParams.parse(request.params);
    const query = listQuery.parse(request.query ?? {});
    try {
      const result = await listRepositoryFindings({
        projectId,
        statuses: parseCsvEnum(query.status, Object.values(FindingStatus)),
        severities: parseCsvEnum(query.severity, Object.values(FindingSeverity)),
        cursor: query.cursor,
        limit: query.limit,
      });
      return successEnvelope(result, getRequestId(request));
    } catch (error) { return findingError(error, request, reply); }
  });

  app.get("/api/projects/:projectId/findings/:findingId", async (request, reply) => {
    const { projectId, findingId } = findingParams.parse(request.params);
    try { return successEnvelope(await requireProjectFinding(projectId, findingId), getRequestId(request)); }
    catch (error) { return findingError(error, request, reply); }
  });

  app.post("/api/projects/:projectId/findings/:findingId/issue", async (request, reply) => {
    if (ownerOnly(request, reply)) return reply;
    const { projectId, findingId } = findingParams.parse(request.params);
    try {
      await requireProjectFinding(projectId, findingId);
      return reply.status(201).send(successEnvelope(await syncFindingIssue(options.env, findingId, request.authUser?.username ?? "owner"), getRequestId(request)));
    } catch (error) { return findingError(error, request, reply); }
  });

  app.post("/api/projects/:projectId/findings/:findingId/investigations", async (request, reply) => {
    if (ownerOnly(request, reply)) return reply;
    const { projectId, findingId } = findingParams.parse(request.params);
    try {
      await requireProjectFinding(projectId, findingId);
      return reply.status(201).send(successEnvelope(await startFindingInvestigation(options.env, findingId, request.authUser?.username ?? "owner"), getRequestId(request)));
    } catch (error) { return findingError(error, request, reply); }
  });

  app.post("/api/projects/:projectId/findings/:findingId/suppress", async (request, reply) => {
    if (ownerOnly(request, reply)) return reply;
    const { projectId, findingId } = findingParams.parse(request.params);
    const body = suppressBody.parse(request.body ?? {});
    try {
      await requireProjectFinding(projectId, findingId);
      return successEnvelope(await suppressRepositoryFinding(findingId, body.reason, body.until ? new Date(body.until) : undefined), getRequestId(request));
    } catch (error) { return findingError(error, request, reply); }
  });

  app.get("/api/projects/:projectId/finding-automation-policy", async (request, reply) => {
    const { projectId } = projectParams.parse(request.params);
    try { return successEnvelope(await getFindingAutomationPolicy(projectId), getRequestId(request)); }
    catch (error) { return findingError(error, request, reply); }
  });

  app.put("/api/projects/:projectId/finding-automation-policy", async (request, reply) => {
    if (ownerOnly(request, reply)) return reply;
    const { projectId } = projectParams.parse(request.params);
    const body = policyBody.parse(request.body ?? {});
    try { return successEnvelope(await updateFindingAutomationPolicy(projectId, { ...body, updatedBy: request.authUser?.username ?? "owner" }), getRequestId(request)); }
    catch (error) { return findingError(error, request, reply); }
  });
};
