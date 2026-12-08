import Fastify, { LogController } from "fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import formbody from "@fastify/formbody";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Writable } from "node:stream";
import { loadEnv, type AppEnv } from "./config/env.js";
import { errorHandlerPlugin } from "./plugins/errorHandler.js";
import { authenticationPlugin } from "./plugins/authentication.js";
import { createRequestId, requestIdPlugin } from "./plugins/requestId.js";
import { registerAIActionRoutes } from "./routes/aiActions.js";
import { registerActivityRoutes } from "./routes/activity.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerEntraAuthRoutes } from "./routes/entraAuth.js";
import { initializeOwner } from "./security/authStore.js";
import { registerAutonomyRoutes } from "./routes/autonomy.js";
import { registerBrainstormRoutes } from "./routes/brainstorms.js";
import { registerBuildRoutes } from "./routes/builds.js";
import { registerBlueprintRoutes } from "./routes/blueprints.js";
import { registerCaptureRoutes } from "./routes/capture.js";
import { registerCheckRoutes } from "./routes/checks.js";
import { registerContextPackRoutes } from "./routes/contextPacks.js";
import { registerEvidenceRoutes } from "./routes/evidence.js";
import { registerDocumentationRoutes } from "./routes/documentation.js";
import { registerFeatureRoutes } from "./routes/features.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerInsightRoutes } from "./routes/insights.js";
import { registerInitiativeRoutes } from "./routes/initiatives.js";
import { registerKnowledgeRoutes } from "./routes/knowledge.js";
import { registerMemoryRuleRoutes } from "./routes/memoryRules.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerPromptRoutes } from "./routes/prompts.js";
import { registerRegressionRoutes } from "./routes/regressions.js";
import { registerRelationshipRoutes } from "./routes/relationships.js";
import { registerReleaseEvidenceRoutes } from "./routes/releaseEvidence.js";
import { registerReviewQueueRoutes } from "./routes/reviewQueue.js";
import { registerRuntimePersistenceRoutes } from "./routes/runtimePersistence.js";
import { registerSystemReadinessRoutes } from "./routes/systemReadiness.js";
import { registerP7RuntimeRoutes } from "./routes/p7Runtime.js";
import { registerSnapshotRoutes } from "./routes/snapshots.js";
import { observabilityPlugin } from "./plugins/observability.js";
import { registerMetricsRoutes } from "./routes/metrics.js";
import { registerGiteaIntegrationRoutes } from "./routes/giteaIntegration.js";
import { registerMcpOAuthRoutes } from "./routes/mcpOAuth.js";
import { registerMcpRoutes } from "./routes/mcp.js";
import { registerAnalysisJobRoutes } from "./routes/analysisJobs.js";
import { registerFindingRoutes } from "./routes/findings.js";
import { registerPortfolioRoutes } from "./routes/portfolio.js";
import { registerOperatingSystemRoutes } from "./routes/operatingSystem.js";

const filename = fileURLToPath(import.meta.url);
const currentDirectory = dirname(filename);

const readPackageVersion = (): string => {
  try {
    const packageJsonPath = resolve(currentDirectory, "../package.json");
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      version?: string;
    };

    return packageJson.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
};

export type BuildAppOptions = {
  env?: AppEnv;
  logStream?: Writable;
};

export const buildApp = async (options: BuildAppOptions = {}) => {
  const env = options.env ?? loadEnv();
  const app = Fastify({
    logController: new LogController({ disableRequestLogging: true }),
    logger: {
      level: env.LOG_LEVEL,
      redact: {
        paths: ["req.headers.authorization", "req.headers.cookie", "req.headers.x-csrf-token", "req.body", "res.headers.set-cookie", "username", "password", "currentPassword", "newPassword", "content", "summary", "outputText"],
        censor: "[REDACTED]",
      },
      ...(options.logStream ? { stream: options.logStream } : {}),
    },
    genReqId: (request) => createRequestId(request.headers["x-request-id"]),
    bodyLimit: 1_048_576,
    trustProxy: env.PROJECTBRAIN_TRUST_PROXY,
  });

  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (request, body, done) => {
    const rawBody = Buffer.isBuffer(body) ? body : Buffer.from(body);
    request.rawBody = rawBody;
    try { done(null, JSON.parse(rawBody.toString("utf8"))); }
    catch (error) { done(error as Error, undefined); }
  });

  await app.register(cookie, { secret: env.PROJECTBRAIN_AUTH_SECRET, hook: "onRequest" });
  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], baseUri: ["'self'"], frameAncestors: ["'none'"], objectSrc: ["'none'"] } } });
  await app.register(rateLimit, { global: true, max: 240, timeWindow: "1 minute" });
  await app.register(formbody);
  await requestIdPlugin(app);
  await observabilityPlugin(app);
  await errorHandlerPlugin(app);
  await initializeOwner(env);
  await authenticationPlugin(app, env);
  await app.register(registerHealthRoutes, {
    env,
    version: readPackageVersion(),
  });
  await app.register(registerMetricsRoutes, { env });
  await app.register(registerAuthRoutes, { env });
  await app.register(registerEntraAuthRoutes, { env });
  await app.register(registerMcpOAuthRoutes, { env });
  await app.register(registerMcpRoutes, { env });
  await app.register(registerGiteaIntegrationRoutes, { env });
  await app.register(registerAnalysisJobRoutes, { env });
  await app.register(registerFindingRoutes, { env });
  await app.register(registerPortfolioRoutes, { env });
  await app.register(registerActivityRoutes, { env });
  await app.register(registerProjectRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
    env,
  });
  await app.register(registerAutonomyRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
    env,
  });
  await app.register(registerFeatureRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerEvidenceRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerContextPackRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerPromptRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerCheckRoutes);
  await app.register(registerBrainstormRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerBuildRoutes);
  await app.register(registerBlueprintRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerRegressionRoutes);
  await app.register(registerSnapshotRoutes);
  await app.register(registerInsightRoutes);
  await app.register(registerRelationshipRoutes);
  await app.register(registerDocumentationRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerKnowledgeRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerInitiativeRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerMemoryRuleRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerCaptureRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerReviewQueueRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerRuntimePersistenceRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerReleaseEvidenceRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerP7RuntimeRoutes, {
    dataSource: env.PROJECTBRAIN_DATA_SOURCE,
  });
  await app.register(registerAIActionRoutes);
  await app.register(registerSystemReadinessRoutes, {
    env,
  });
  await app.register(registerOperatingSystemRoutes, { env });

  return app;
};
