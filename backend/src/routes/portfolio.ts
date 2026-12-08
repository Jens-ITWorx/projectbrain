import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { excludePortfolioRepository, getPortfolioControlPlane, listPortfolioRepositories, reconcilePortfolioRepositories, restorePortfolioRepository } from "../services/portfolioControlPlane.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";
import { cancelPortfolioAnalysisJob, createPortfolioAnalysisJob, getPortfolioAnalysisJob, getPortfolioAnalysisJobResults } from "../repositories/analysisJobRepository.js";
import { syncGitSources } from "../services/gitSourceSync.js";

const reconcileBody = z.object({
  dryRun: z.boolean().default(true),
  repositoryFullNames: z.array(z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/)).max(50).optional(),
});
const repositoryParams = z.object({ repositoryId: z.string().min(1) });
const jobParams = z.object({ jobId: z.string().min(1) });
const resultPageQuery = z.object({
  cursor: z.string().regex(/^\d+$/).optional(),
  pageSize: z.coerce.number().int().min(1).max(10).default(8),
  characterBudget: z.coerce.number().int().min(4_000).max(32_000).default(16_000),
});
const exclusionBody = z.object({ reason: z.string().trim().min(3).max(2_000) });

const requireOwner = (request: FastifyRequest, reply: FastifyReply) => request.authUser?.role === "owner"
  ? false
  : Boolean(reply.status(403).send(errorEnvelope("OWNER_ACCESS_REQUIRED", "Owner access is required for portfolio administration.", getRequestId(request))));

const portfolioError = (error: unknown, request: FastifyRequest, reply: FastifyReply) => {
  const code = error instanceof Error ? error.message : "PORTFOLIO_OPERATION_FAILED";
  const status = code.endsWith("NOT_FOUND") ? 404 : code.includes("ALREADY_ONBOARDED") ? 409 : 502;
  return reply.status(status).send(errorEnvelope(code, "The portfolio operation could not be completed.", getRequestId(request)));
};

export const registerPortfolioRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  app.post("/api/portfolio/sources/sync-git", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    try { return reply.status(202).send(successEnvelope(await syncGitSources(options.env, { force: true }), getRequestId(request))); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/projects/:projectId/sources/sync-git", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { projectId } = request.params as { projectId: string };
    try { return reply.status(202).send(successEnvelope(await syncGitSources(options.env, { projectId, force: true }), getRequestId(request))); }
    catch (error) { return portfolioError(error, request, reply); }
  });
  app.get("/api/portfolio/control-plane", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    try { return successEnvelope(await getPortfolioControlPlane(options.env, request.authUser?.username ?? "owner"), getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.get("/api/portfolio/repositories", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    try { return successEnvelope(await listPortfolioRepositories(options.env), getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/portfolio/reconcile", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const body = reconcileBody.parse(request.body ?? {});
    try {
      const result = await reconcilePortfolioRepositories(options.env, `web:${request.authUser!.username}`, body);
      const sourceSync = body.dryRun ? undefined : await syncGitSources(options.env);
      return reply.status(body.dryRun ? 200 : 202).send(successEnvelope({ ...result, sourceSync }, getRequestId(request)));
    } catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/portfolio/analysis-jobs", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    try {
      const result = await createPortfolioAnalysisJob(options.env, `web:${request.authUser!.username}:portfolio`, {
        includeBranches: true,
        includePullRequests: true,
        includeActions: true,
      });
      return reply.status(result.deduplicated ? 200 : 202).send(successEnvelope(result, getRequestId(request)));
    } catch (error) { return portfolioError(error, request, reply); }
  });

  app.get("/api/portfolio/analysis-jobs/:jobId", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { jobId } = jobParams.parse(request.params);
    try { return successEnvelope({ job: await getPortfolioAnalysisJob(jobId) }, getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.get("/api/portfolio/analysis-jobs/:jobId/results", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { jobId } = jobParams.parse(request.params);
    const query = resultPageQuery.parse(request.query ?? {});
    try { return successEnvelope(await getPortfolioAnalysisJobResults(jobId, query), getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/portfolio/analysis-jobs/:jobId/cancel", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { jobId } = jobParams.parse(request.params);
    try { return successEnvelope({ job: await cancelPortfolioAnalysisJob(jobId) }, getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/portfolio/repositories/:repositoryId/exclude", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { repositoryId } = repositoryParams.parse(request.params);
    const { reason } = exclusionBody.parse(request.body ?? {});
    try { return successEnvelope(await excludePortfolioRepository(repositoryId, reason), getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });

  app.post("/api/portfolio/repositories/:repositoryId/restore", async (request, reply) => {
    if (requireOwner(request, reply)) return reply;
    const { repositoryId } = repositoryParams.parse(request.params);
    try { return successEnvelope(await restorePortfolioRepository(repositoryId), getRequestId(request)); }
    catch (error) { return portfolioError(error, request, reply); }
  });
};
