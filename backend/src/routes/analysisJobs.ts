import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { cancelProjectAnalysisJob, createPortfolioAnalysisJob, getProjectAnalysisJob, getProjectAnalysisJobResults, listProjectAnalysisJobs } from "../repositories/analysisJobRepository.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import type { AppEnv } from "../config/env.js";

const projectParams = z.object({ projectId: z.string().min(1) });
const jobParams = projectParams.extend({ jobId: z.string().min(1) });
const startBody = z.object({
  repositoryIds: z.array(z.string().trim().min(1)).max(200).optional(),
  includeBranches: z.boolean().default(true),
  includePullRequests: z.boolean().default(true),
  includeActions: z.boolean().default(true),
  changedPaths: z.array(z.string().trim().min(1)).max(200).optional(),
});
const pageQuery = z.object({
  cursor: z.string().regex(/^\d+$/).optional(),
  pageSize: z.coerce.number().int().min(1).max(10).default(5),
  characterBudget: z.coerce.number().int().min(4000).max(32000).default(24000),
});

const requireOwner = (request: FastifyRequest) => request.authUser?.role === "owner";
const analysisError = (error: unknown, request: FastifyRequest, reply: FastifyReply) => {
  const code = error instanceof Error ? error.message : "ANALYSIS_JOB_FAILED";
  const status = code.endsWith("NOT_FOUND") ? 404 : code.endsWith("LIMIT_EXCEEDED") ? 422 : 409;
  return reply.status(status).send(errorEnvelope(code, code === "ANALYSIS_REPOSITORIES_NOT_FOUND" ? "No linked repositories match this analysis scope." : "The repository analysis request could not be completed.", getRequestId(request)));
};

export const registerAnalysisJobRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  app.get("/api/projects/:projectId/analysis-jobs", async (request) => {
    const { projectId } = projectParams.parse(request.params);
    const limit = z.coerce.number().int().min(1).max(25).default(10).parse((request.query as { limit?: unknown }).limit);
    return successEnvelope({ items: await listProjectAnalysisJobs(projectId, limit) }, getRequestId(request));
  });

  app.post("/api/projects/:projectId/analysis-jobs", async (request, reply) => {
    if (!requireOwner(request)) return reply.status(403).send(errorEnvelope("ANALYSIS_JOB_OWNER_REQUIRED", "Only the project owner can start server-side analyses.", getRequestId(request)));
    const { projectId } = projectParams.parse(request.params);
    const body = startBody.parse(request.body ?? {});
    try {
      const result = await createPortfolioAnalysisJob(options.env, `web:${request.authUser!.username}`, {
        projectIds: [projectId],
        repositoryIds: body.repositoryIds,
        includeBranches: body.includeBranches,
        includePullRequests: body.includePullRequests,
        includeActions: body.includeActions,
        changedPaths: body.changedPaths,
      });
      return reply.status(result.deduplicated ? 200 : 202).send(successEnvelope(result, getRequestId(request)));
    } catch (error) {
      return analysisError(error, request, reply);
    }
  });

  app.get("/api/projects/:projectId/analysis-jobs/:jobId", async (request, reply) => {
    const { projectId, jobId } = jobParams.parse(request.params);
    try {
      return successEnvelope({ job: await getProjectAnalysisJob(projectId, jobId) }, getRequestId(request));
    } catch (error) {
      return analysisError(error, request, reply);
    }
  });

  app.get("/api/projects/:projectId/analysis-jobs/:jobId/results", async (request, reply) => {
    const { projectId, jobId } = jobParams.parse(request.params);
    const query = pageQuery.parse(request.query ?? {});
    try {
      return successEnvelope(await getProjectAnalysisJobResults(projectId, jobId, { cursor: query.cursor, pageSize: query.pageSize, characterBudget: query.characterBudget }), getRequestId(request));
    } catch (error) {
      return analysisError(error, request, reply);
    }
  });

  app.post("/api/projects/:projectId/analysis-jobs/:jobId/cancel", async (request, reply) => {
    if (!requireOwner(request)) return reply.status(403).send(errorEnvelope("ANALYSIS_JOB_OWNER_REQUIRED", "Only the project owner can cancel server-side analyses.", getRequestId(request)));
    const { projectId, jobId } = jobParams.parse(request.params);
    try {
      return successEnvelope({ job: await cancelProjectAnalysisJob(projectId, jobId) }, getRequestId(request));
    } catch (error) {
      return analysisError(error, request, reply);
    }
  });
};
