import { validateDeliveryForReview, validateDeliveryForMerge } from "../services/deliveryMergeValidation.js";
import { resolveDeliveryMergePolicy } from "../integrations/gitea/mergePolicy.js";
import { assertDeliveryWriteAllowed, cleanupDeliveryBranch } from "../services/featureDeliveryFlow.js";
import type { FastifyInstance } from "fastify";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { GiteaApiError } from "../integrations/gitea/client.js";
import { assertExpectedFileSha, assertFileSize, assertProjectBrainBranch, assertReadablePath, assertSuccessfulActionRuns, assertWritablePath, findReusableDeliveryPullRequest, successfulFullActionRun } from "../integrations/gitea/policy.js";
import { finishExternalOperation, getGiteaClient, getLinkedRepository, GiteaRepositoryOwnershipConflictError, GiteaRepositoryTransferBlockedError, linkRepository, listLinkedRepositories, listProjectRepositories, markExternalOperationExecuting, prepareExternalOperation, recordMcpAudit, unlinkRepository, unlinkRepositoryById, type LinkedRepository } from "../integrations/gitea/service.js";
import type { GiteaContent } from "../integrations/gitea/types.js";
import { getFeatureDelivery, openFeatureDeliveryPullRequest, reconcileFeatureDeliveryPullRequest, recordFeatureDeliveryActionValidation, recordFeatureDeliveryProgress, recordFeatureDeliverySourceReviewEvidence, startFeatureDelivery } from "../repositories/featureDeliveryRepository.js";
import { queueFindingVerificationForDelivery, reconcileFindingIssueWebhook } from "../repositories/findingRepository.js";
import { createPortfolioAnalysisJob } from "../repositories/analysisJobRepository.js";
import { syncGitSources } from "../services/gitSourceSync.js";
import { reconcileGiteaAutonomyExecution } from "../services/giteaAutonomyExecution.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

declare module "fastify" { interface FastifyRequest { rawBody?: Buffer } }

export const hasGiteaAdminAccess = (role?: string) => role === "owner";
const ownerOnly = (request: { authUser?: { role: string } }, reply: { status: (code: number) => { send: (body: unknown) => unknown } }, requestId: string) =>
  hasGiteaAdminAccess(request.authUser?.role) ? undefined : reply.status(403).send(errorEnvelope("OWNER_ACCESS_REQUIRED", "Owner access is required for Gitea integration administration", requestId));

const linkSchema = z.object({
  repository: z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
  accessMode: z.enum(["read_only", "read_write"]).default("read_write"),
  role: z.enum(["primary", "frontend", "backend", "infra", "docs", "shared", "other"]).optional(),
  isPrimary: z.boolean().optional(),
  transfer: z.boolean().optional().default(false),
});

const treeQuerySchema = z.object({ path: z.string().max(1000).optional().default(""), ref: z.string().max(200).optional(), repositoryId: z.string().min(1).optional() });
const fileQuerySchema = z.object({ path: z.string().min(1).max(1000), ref: z.string().max(200).optional(), repositoryId: z.string().min(1).optional() });
const branchSchema = z.object({ deliveryId: z.string().min(1), repositoryId: z.string().min(1).optional(), branch: z.string().min(1).max(300), sourceBranch: z.string().min(1).max(300).optional() });
const fileWriteSchema = z.object({
  deliveryId: z.string().min(1),
  branch: z.string().min(1).max(300), path: z.string().min(1).max(1000), content: z.string(),
  message: z.string().trim().min(3).max(200), expectedSha: z.string().min(1).max(200).optional(),
});
const pullRequestSchema = z.object({
  deliveryId: z.string().min(1),
  branch: z.string().min(1).max(300), title: z.string().trim().min(3).max(200), body: z.string().max(20_000).default(""),
});
const deleteFileSchema = z.object({ deliveryId: z.string().min(1), branch: z.string().min(1).max(300), path: z.string().min(1).max(1000), message: z.string().trim().min(3).max(200), expectedSha: z.string().min(1).max(200) });
const mergePullRequestSchema = z.object({
  deliveryId: z.string().min(1), expectedHeadSha: z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i),
  method: z.enum(["merge", "rebase", "rebase-merge", "squash", "fast-forward-only"]).default("squash"), deleteBranch: z.boolean().default(true),
});
const pullRequestWebhookSchema = z.object({
  action: z.string(), number: z.number().int().positive(),
  repository: z.object({ full_name: z.string().regex(/^[^/]+\/[^/]+$/) }),
  pull_request: z.object({ number: z.number().int().positive(), state: z.string(), merged: z.boolean(), merged_at: z.string().optional().nullable(), merge_commit_sha: z.string().optional().nullable(), head: z.object({ sha: z.string() }) }),
  sender: z.object({ login: z.string() }).optional(),
});
const issueWebhookSchema = z.object({
  action: z.string(),
  repository: z.object({ full_name: z.string().regex(/^[^/]+\/[^/]+$/) }),
  issue: z.object({ number: z.number().int().positive(), state: z.string(), title: z.string(), html_url: z.string().url() }),
  sender: z.object({ login: z.string() }).optional(),
});
const pushWebhookSchema = z.object({
  ref: z.string().min(1),
  after: z.string().optional(),
  repository: z.object({ full_name: z.string().regex(/^[^/]+\/[^/]+$/) }),
  sender: z.object({ login: z.string() }).optional(),
});

export const verifyGiteaWebhookSignature = (body: Buffer, signature: string | undefined, secret: string) => {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(body).digest("hex"), "utf8");
  const supplied = Buffer.from(signature.toLowerCase(), "utf8");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
};

export const integrationError = (error: unknown): { status: number; code: string; message: string } => {
  if (error instanceof GiteaRepositoryOwnershipConflictError) {
    return {
      status: 409,
      code: error.code,
      message: `${error.repositoryFullName} is al gekoppeld aan project '${error.sourceProjectName}'. Bevestig expliciet dat je de repository naar dit project wilt verplaatsen.`,
    };
  }
  if (error instanceof GiteaRepositoryTransferBlockedError) {
    return {
      status: 409,
      code: error.code,
      message: `${error.repositoryFullName} heeft ${error.deliveryRunCount} gekoppelde deliveryrun(s). Verplaatsen is geblokkeerd om projectgeschiedenis niet te beschadigen.`,
    };
  }
  if (error instanceof GiteaApiError) return { status: error.status === 404 ? 404 : 502, code: error.code, message: error.message };
  const code = error instanceof Error ? error.message : "GITEA_INTEGRATION_FAILED";
  if (code === "PROJECT_NOT_FOUND") return { status: 404, code, message: "Project not found" };
  if (code === "GITEA_LINK_NOT_FOUND") return { status: 404, code, message: "No Gitea repository is linked to this project" };
  if (code === "GITEA_CONTENT_NOT_FILE") return { status: 400, code, message: "The selected repository entry is not a readable text file" };
  if (code === "GITEA_NOT_CONFIGURED") return { status: 503, code, message: "Gitea is not configured on this server" };
  if (code === "FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED") return { status: 502, code, message: "Gitea confirmed the merge, but ProjectBrain could not persist its trusted completion receipt. An authorized operator must reconcile the exact existing PR and delivery; automatic completion is blocked." };
  if (code === "FEATURE_DELIVERY_MERGE_UNCONFIRMED") return { status: 502, code, message: "The merge request may have changed Gitea, but its exact PR, source head, target branch and merge commit could not be confirmed. Inspect the existing PR and delivery before taking further action." };
  if (code === "FEATURE_DELIVERY_SOURCE_RECEIPT_MISSING") return { status: 409, code, message: "This PR was merged before ProjectBrain recorded trusted protected-source review evidence. Merge status and webhooks cannot backfill the missing receipt; an authorized operator must reconcile the exact source review evidence." };
  if (code === "GITEA_WRITE_ACCESS_REQUIRED") return { status: 403, code, message: "The configured Gitea identity has no write access" };
  if (["PROJECTBRAIN_BRANCH_FORBIDDEN", "DEFAULT_BRANCH_WRITE_FORBIDDEN", "SENSITIVE_PATH_FORBIDDEN", "REPOSITORY_PATH_FORBIDDEN"].includes(code)) return { status: 403, code, message: "The requested repository operation is outside the ProjectBrain safety policy" };
  if (code === "MCP_FILE_TOO_LARGE") return { status: 413, code, message: "The file is larger than the ProjectBrain editing limit" };
  if (code === "GITEA_FILE_CONFLICT") return { status: 409, code, message: "This file changed after you opened it. Reload it before committing your changes" };
  if (code === "GITEA_REPOSITORY_READ_ONLY") return { status: 403, code, message: "This ProjectBrain project has read-only repository access" };
  if (code.startsWith("FEATURE_DELIVERY_")) return { status: code.endsWith("NOT_FOUND") ? 404 : 409, code, message: "This repository change is not allowed by the selected delivery plan" };
  return { status: 400, code, message: "The Gitea repository link could not be saved" };
};

const decodeFile = (content: GiteaContent) => {
  if (content.type !== "file" || content.encoding !== "base64" || typeof content.content !== "string") throw new Error("GITEA_CONTENT_NOT_FILE");
  return Buffer.from(content.content.replace(/\s/g, ""), "base64").toString("utf8");
};

const requireWorkbenchLink = async (projectId: string, write = false, repositoryId?: string): Promise<LinkedRepository> => {
  const link = repositoryId
    ? (await listProjectRepositories(projectId)).find((candidate) => candidate.id === repositoryId)
    : await getLinkedRepository(projectId);
  if (!link) throw new Error("GITEA_LINK_NOT_FOUND");
  if (write && link.accessMode !== "read_write") throw new Error("GITEA_REPOSITORY_READ_ONLY");
  return link;
};

type WorkbenchAuditInput = { link?: LinkedRepository; actor: string; toolName: string; branch?: string; outcome: "succeeded" | "failed" | "denied"; errorCode?: string; started: number };

const recordWorkbenchAudit = (input: WorkbenchAuditInput) =>
  recordMcpAudit({
    projectId: input.link?.projectId, actor: input.actor, toolName: `workbench.${input.toolName}`,
    repository: input.link?.fullName, branch: input.branch, outcome: input.outcome, errorCode: input.errorCode,
    durationMs: Date.now() - input.started,
  });

const beginWorkbenchMutation = async (input: Omit<WorkbenchAuditInput, "outcome" | "errorCode">) => {
  if (!input.link) throw new Error("GITEA_LINK_NOT_FOUND");
  const operation = await prepareExternalOperation({ projectId: input.link.projectId, actor: input.actor, action: `workbench.${input.toolName}`, target: { repository: input.link.fullName, branch: input.branch } });
  await markExternalOperationExecuting(operation.operationId);
  return operation;
};

const finishWorkbenchMutation = async (operationId: string, outcome: "succeeded" | "failed" | "denied", started: number, errorCode?: string, operationStatus?: "unknown") => {
  const operation = await finishExternalOperation(operationId, { status: operationStatus ?? (outcome === "succeeded" ? "succeeded" : "failed"), errorCode });
  const target = operation.targetJson && typeof operation.targetJson === "object" && !Array.isArray(operation.targetJson) ? operation.targetJson as Record<string, unknown> : {};
  await recordMcpAudit({ operationId, projectId: operation.projectId, actor: operation.actor, toolName: operation.action, repository: typeof target.repository === "string" ? target.repository : undefined, branch: typeof target.branch === "string" ? target.branch : undefined, outcome, errorCode, durationMs: Date.now() - started });
};

export const registerGiteaIntegrationRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const { env } = options;

  app.post("/api/integrations/gitea/webhook", async (request, reply) => {
    if (!env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET) return reply.status(503).send(errorEnvelope("GITEA_WEBHOOK_NOT_CONFIGURED", "Gitea webhook processing is not configured", getRequestId(request)));
    const signature = Array.isArray(request.headers["x-gitea-signature"]) ? request.headers["x-gitea-signature"][0] : request.headers["x-gitea-signature"];
    if (!request.rawBody || !verifyGiteaWebhookSignature(request.rawBody, signature, env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET)) return reply.status(401).send(errorEnvelope("GITEA_WEBHOOK_SIGNATURE_INVALID", "Webhook signature is invalid", getRequestId(request)));
    const event = Array.isArray(request.headers["x-gitea-event"]) ? request.headers["x-gitea-event"][0] : request.headers["x-gitea-event"];
    const deliveryHeader = Array.isArray(request.headers["x-gitea-delivery"]) ? request.headers["x-gitea-delivery"][0] : request.headers["x-gitea-delivery"];
    const operationId = deliveryHeader ? `gitea-webhook:${deliveryHeader}` : undefined;
    if (operationId && await prisma.mcpAuditEvent.findUnique({ where: { operationId } })) return successEnvelope({ accepted: true, duplicate: true }, getRequestId(request));
    if (event === "push") {
      const parsed = pushWebhookSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(errorEnvelope("GITEA_WEBHOOK_PAYLOAD_INVALID", "Webhook payload is invalid", getRequestId(request)));
      const [owner, repository] = parsed.data.repository.full_name.split("/");
      const actor = parsed.data.sender?.login ?? "gitea-webhook";
      const link = await prisma.giteaRepositoryLink.findUnique({ where: { owner_repository: { owner, repository } }, select: { id: true, projectId: true } });
      const recent = link ? await prisma.analysisJob.findFirst({
        where: { actor: "system:webhook:push", createdAt: { gte: new Date(Date.now() - 5 * 60_000) }, items: { some: { repositoryLinkId: link.id } } },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true },
      }) : undefined;
      const analysis = link && !recent
        ? await createPortfolioAnalysisJob(env, "system:webhook:push", { projectIds: [link.projectId], repositoryIds: [link.id], includeBranches: true, includePullRequests: true, includeActions: true })
        : recent ? { job: recent, deduplicated: true } : undefined;
      const sourceSync = link ? await syncGitSources(env, { repositoryLinkId: link.id }).catch(() => undefined) : undefined;
      const autonomy = link ? await reconcileGiteaAutonomyExecution(env, link.projectId, actor).catch(() => undefined) : undefined;
      await recordMcpAudit({ operationId, projectId: link?.projectId, actor, toolName: "webhook.push", repository: parsed.data.repository.full_name, branch: parsed.data.ref.replace(/^refs\/heads\//, ""), outcome: "succeeded", durationMs: 0, metadata: { matched: Boolean(link), analysisQueued: Boolean(analysis), sourceSync, autonomyReconciled: Boolean(autonomy?.changed), deduplicated: analysis?.deduplicated ?? false } });
      return successEnvelope({ accepted: true, matched: Boolean(link), analysis, autonomy }, getRequestId(request));
    }
    if (event === "pull_request") {
      const parsed = pullRequestWebhookSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(errorEnvelope("GITEA_WEBHOOK_PAYLOAD_INVALID", "Webhook payload is invalid", getRequestId(request)));
      const [owner, repository] = parsed.data.repository.full_name.split("/");
      const actor = parsed.data.sender?.login ?? "gitea-webhook";
      const repositoryLink = await prisma.giteaRepositoryLink.findUnique({
        where: { owner_repository: { owner, repository } },
        select: { id: true, projectId: true },
      });
      const reconciled = await reconcileFeatureDeliveryPullRequest({ owner, repository, number: parsed.data.pull_request.number, state: parsed.data.pull_request.state === "open" ? "open" : "closed", merged: parsed.data.pull_request.merged, mergedAt: parsed.data.pull_request.merged_at ?? undefined, mergeCommitSha: parsed.data.pull_request.merge_commit_sha ?? undefined, headSha: parsed.data.pull_request.head.sha, actor });
      const verification = reconciled && parsed.data.pull_request.merged ? await queueFindingVerificationForDelivery(env, reconciled.projectId, reconciled.id).catch(() => undefined) : undefined;
      const autonomy = repositoryLink ? await reconcileGiteaAutonomyExecution(env, repositoryLink.projectId, actor).catch(() => undefined) : undefined;
      await recordMcpAudit({ operationId, projectId: repositoryLink?.projectId ?? reconciled?.projectId, actor, toolName: "webhook.pull_request", repository: parsed.data.repository.full_name, outcome: "succeeded", durationMs: 0, metadata: { action: parsed.data.action, pullRequestNumber: parsed.data.pull_request.number, matchedRepository: Boolean(repositoryLink), matchedDelivery: Boolean(reconciled), autonomyReconciled: Boolean(autonomy?.changed), verificationQueued: Boolean(verification) } });
      return successEnvelope({ accepted: true, matched: Boolean(repositoryLink ?? reconciled), delivery: reconciled, autonomy, verification }, getRequestId(request));
    }
    if (event === "issues" || event === "issue_comment") {
      const parsed = issueWebhookSchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send(errorEnvelope("GITEA_WEBHOOK_PAYLOAD_INVALID", "Webhook payload is invalid", getRequestId(request)));
      const [owner, repository] = parsed.data.repository.full_name.split("/");
      const actor = parsed.data.sender?.login ?? "gitea-webhook";
      const finding = await reconcileFindingIssueWebhook({ owner, repository, issueNumber: parsed.data.issue.number, state: parsed.data.issue.state, title: parsed.data.issue.title, url: parsed.data.issue.html_url, actor });
      await recordMcpAudit({ operationId, projectId: finding?.projectId ?? undefined, actor, toolName: `webhook.${event}`, repository: parsed.data.repository.full_name, outcome: "succeeded", durationMs: 0, metadata: { action: parsed.data.action, issueNumber: parsed.data.issue.number, matched: Boolean(finding) } });
      return successEnvelope({ accepted: true, matched: Boolean(finding), finding }, getRequestId(request));
    }
    return successEnvelope({ accepted: true, ignored: true, event }, getRequestId(request));
  });

  app.get("/api/integrations/gitea/status", async (request) => {
    const configured = Boolean(env.PROJECTBRAIN_GITEA_URL && env.PROJECTBRAIN_GITEA_TOKEN);
    if (!configured) return successEnvelope({ configured: false, reachable: false, mcpEnabled: env.PROJECTBRAIN_MCP_ENABLED, publicUrl: env.PROJECTBRAIN_PUBLIC_URL, linkedRepositories: 0 }, getRequestId(request));
    try {
      const client = getGiteaClient(env);
      const [user, linkedRepositories, upstreamGitea] = await Promise.all([client.getCurrentUser(), prisma.giteaRepositoryLink.count(), client.getUpstreamCompatibility()]);
      return successEnvelope({ configured: true, reachable: true, baseUrl: env.PROJECTBRAIN_GITEA_URL, identity: user.login, upstreamGitea, mcpEnabled: env.PROJECTBRAIN_MCP_ENABLED, mcpUrl: env.PROJECTBRAIN_PUBLIC_URL ? `${env.PROJECTBRAIN_PUBLIC_URL.replace(/\/$/, "")}/mcp` : undefined, linkedRepositories }, getRequestId(request));
    } catch (error) {
      return successEnvelope({ configured: true, reachable: false, baseUrl: env.PROJECTBRAIN_GITEA_URL, mcpEnabled: env.PROJECTBRAIN_MCP_ENABLED, error: integrationError(error).message, linkedRepositories: await prisma.giteaRepositoryLink.count() }, getRequestId(request));
    }
  });

  app.get("/api/integrations/gitea/repositories", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    try {
      const repositories = await getGiteaClient(env).listRepositories();
      return successEnvelope(repositories.map((repo) => ({ id: repo.id, name: repo.name, fullName: repo.full_name, description: repo.description, private: repo.private, archived: repo.archived, defaultBranch: repo.default_branch, htmlUrl: repo.html_url, updatedAt: repo.updated_at, canPush: Boolean(repo.permissions?.push || repo.permissions?.admin) })), getRequestId(request));
    } catch (error) {
      const failure = integrationError(error);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.get("/api/integrations/gitea/links", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    return successEnvelope(await listLinkedRepositories(), getRequestId(request));
  });

  app.get("/api/projects/:projectId/gitea", async (request, reply) => {
    const projectId = (request.params as { projectId: string }).projectId;
    const link = await getLinkedRepository(projectId);
    if (!link) return reply.status(404).send(errorEnvelope("GITEA_LINK_NOT_FOUND", "No Gitea repository is linked to this project", getRequestId(request)));
    return successEnvelope(link, getRequestId(request));
  });

  app.get("/api/projects/:projectId/gitea/repositories", async (request) =>
    successEnvelope(await listProjectRepositories((request.params as { projectId: string }).projectId), getRequestId(request)));

  app.get("/api/projects/:projectId/gitea/workspace", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = treeQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A valid repository path and ref are required", getRequestId(request)));
    try {
      const link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, false, parsed.data.repositoryId);
      const client = getGiteaClient(env);
      const ref = parsed.data.ref ?? link.defaultBranch;
      const path = parsed.data.path ? assertReadablePath(parsed.data.path) : "";
      const [contents, branches, pullRequests] = await Promise.all([
        client.getContents(link.owner, link.repository, path, ref),
        client.listBranches(link.owner, link.repository),
        client.listPullRequests(link.owner, link.repository, "open"),
      ]);
      const entries = (Array.isArray(contents) ? contents : [contents]).map(({ content: _content, ...entry }) => entry);
      return successEnvelope({ link, path, ref, entries, branches, pullRequests }, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.get("/api/projects/:projectId/gitea/file", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = fileQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A valid file path and ref are required", getRequestId(request)));
    try {
      const link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, false, parsed.data.repositoryId);
      const path = assertReadablePath(parsed.data.path);
      const ref = parsed.data.ref ?? link.defaultBranch;
      const file = await getGiteaClient(env).getContents(link.owner, link.repository, path, ref);
      if (Array.isArray(file)) throw new Error("GITEA_CONTENT_NOT_FILE");
      return successEnvelope({ path, ref, sha: file.sha, size: file.size, content: decodeFile(file), htmlUrl: file.html_url }, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/gitea/branches", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = branchSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A valid ChatGPT or ProjectBrain delivery branch is required", getRequestId(request)));
    const started = Date.now(); let link: LinkedRepository | undefined; let auditId: string | undefined;
    try {
      link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, true, parsed.data.repositoryId);
      const branch = assertProjectBrainBranch(parsed.data.branch, link.defaultBranch);
      const delivery = await getFeatureDelivery(link.projectId, parsed.data.deliveryId);
      if (delivery.approvalState !== "approved" || delivery.spec.status !== "approved") throw new Error("FEATURE_DELIVERY_APPROVAL_REQUIRED");
      auditId = (await beginWorkbenchMutation({ link, actor: request.authUser?.username ?? "owner", toolName: "create_branch", branch, started })).operationId;
      const client = getGiteaClient(env);
      const base = await client.getBranch(link.owner, link.repository, parsed.data.sourceBranch ?? link.defaultBranch);
      const created = await client.createBranch(link.owner, link.repository, branch, parsed.data.sourceBranch ?? link.defaultBranch);
      const updatedDelivery = await startFeatureDelivery(link.projectId, parsed.data.deliveryId, branch, request.authUser?.username ?? "owner", { repositoryLinkId: link.id, baseCommitSha: base.commit.id, headSha: created.commit.id });
      await finishWorkbenchMutation(auditId, "succeeded", started);
      return reply.status(201).send(successEnvelope({ branch: created, repository: link.fullName, delivery: updatedDelivery }, getRequestId(request)));
    } catch (error) {
      const failure = integrationError(error); const deniedOutcome = failure.status === 403 ? "denied" : "failed";
      if (auditId) await finishWorkbenchMutation(auditId, deniedOutcome, started, failure.code).catch(() => undefined);
      else await recordWorkbenchAudit({ link, actor: request.authUser?.username ?? "owner", toolName: "create_branch", branch: parsed.data.branch, outcome: deniedOutcome, errorCode: failure.code, started }).catch(() => undefined);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.put("/api/projects/:projectId/gitea/file", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = fileWriteSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A branch, safe path, content and commit message are required", getRequestId(request)));
    const started = Date.now(); let link: LinkedRepository | undefined; let auditId: string | undefined;
    try {
      const delivery = await getFeatureDelivery((request.params as { projectId: string }).projectId, parsed.data.deliveryId);
      link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, true, delivery.spec.repositoryId);
      const branch = assertProjectBrainBranch(parsed.data.branch, link.defaultBranch);
      const path = assertWritablePath(parsed.data.path); assertFileSize(parsed.data.content);
      const client = getGiteaClient(env); await client.getBranch(link.owner, link.repository, branch);
      await assertDeliveryWriteAllowed(delivery, branch, client, link);
      let existing: GiteaContent | undefined;
      try { const current = await client.getContents(link.owner, link.repository, path, branch); if (!Array.isArray(current)) existing = current; }
      catch (error) { if (!(error instanceof GiteaApiError && error.status === 404)) throw error; }
      assertExpectedFileSha(parsed.data.expectedSha, existing?.sha);
      auditId = (await beginWorkbenchMutation({ link, actor: request.authUser?.username ?? "owner", toolName: "upsert_file", branch, started })).operationId;
      const result = existing
        ? await client.updateFile(link.owner, link.repository, path, branch, parsed.data.expectedSha!, parsed.data.content, parsed.data.message)
        : await client.createFile(link.owner, link.repository, path, branch, parsed.data.content, parsed.data.message);
      const [head, current] = await Promise.all([client.getBranch(link.owner, link.repository, branch), client.getContents(link.owner, link.repository, path, branch)]);
      const written = Array.isArray(current) ? undefined : current;
      const updatedDelivery = await recordFeatureDeliveryProgress(link.projectId, parsed.data.deliveryId, { changes: [{ path, operation: existing ? "update" : "create", beforeSha: existing?.sha, afterSha: written?.sha, commitSha: head.commit.id }], headSha: head.commit.id }, request.authUser?.username ?? "owner");
      await finishWorkbenchMutation(auditId, "succeeded", started);
      return successEnvelope({ repository: link.fullName, branch, path, action: existing ? "updated" : "created", result, delivery: updatedDelivery }, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error); const deniedOutcome = failure.status === 403 ? "denied" : "failed";
      if (auditId) await finishWorkbenchMutation(auditId, deniedOutcome, started, failure.code).catch(() => undefined);
      else await recordWorkbenchAudit({ link, actor: request.authUser?.username ?? "owner", toolName: "upsert_file", branch: parsed.data.branch, outcome: deniedOutcome, errorCode: failure.code, started }).catch(() => undefined);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.delete("/api/projects/:projectId/gitea/file", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = deleteFileSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A delivery, branch, path, SHA and commit message are required", getRequestId(request)));
    const started = Date.now(); let link: LinkedRepository | undefined; let auditId: string | undefined;
    try {
      const delivery = await getFeatureDelivery((request.params as { projectId: string }).projectId, parsed.data.deliveryId);
      link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, true, delivery.spec.repositoryId);
      const branch = assertProjectBrainBranch(parsed.data.branch, link.defaultBranch);
      const path = assertWritablePath(parsed.data.path); const client = getGiteaClient(env);
      await assertDeliveryWriteAllowed(delivery, branch, client, link);
      const file = await client.getContents(link.owner, link.repository, path, branch); if (Array.isArray(file)) throw new Error("GITEA_CONTENT_NOT_FILE");
      assertExpectedFileSha(parsed.data.expectedSha, file.sha);
      auditId = (await beginWorkbenchMutation({ link, actor: request.authUser?.username ?? "owner", toolName: "delete_file", branch, started })).operationId;
      const result = await client.deleteFile(link.owner, link.repository, path, branch, file.sha, parsed.data.message);
      const head = await client.getBranch(link.owner, link.repository, branch);
      const updatedDelivery = await recordFeatureDeliveryProgress(link.projectId, parsed.data.deliveryId, { changes: [{ path, operation: "delete", beforeSha: file.sha, commitSha: head.commit.id }], headSha: head.commit.id }, request.authUser?.username ?? "owner");
      await finishWorkbenchMutation(auditId, "succeeded", started);
      return successEnvelope({ repository: link.fullName, branch, path, result, delivery: updatedDelivery }, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error); const deniedOutcome = failure.status === 403 ? "denied" : "failed";
      if (auditId) await finishWorkbenchMutation(auditId, deniedOutcome, started, failure.code).catch(() => undefined);
      else await recordWorkbenchAudit({ link, actor: request.authUser?.username ?? "owner", toolName: "delete_file", branch: parsed.data.branch, outcome: deniedOutcome, errorCode: failure.code, started }).catch(() => undefined);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/gitea/pull-requests", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = pullRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A branch, title and optional description are required", getRequestId(request)));
    const started = Date.now(); let link: LinkedRepository | undefined; let auditId: string | undefined;
    try {
      const delivery = await getFeatureDelivery((request.params as { projectId: string }).projectId, parsed.data.deliveryId);
      link = await requireWorkbenchLink((request.params as { projectId: string }).projectId, true, delivery.spec.repositoryId);
      const branch = assertProjectBrainBranch(parsed.data.branch, link.defaultBranch);
      if (delivery.approvalState !== "approved" || delivery.spec.branch !== branch || delivery.spec.status !== "validating") throw new Error("FEATURE_DELIVERY_COMPLETION_FORBIDDEN");
      const client = getGiteaClient(env); const head = await client.getBranch(link.owner, link.repository, branch);
      const validationPolicy = await validateDeliveryForReview(env, client, link, delivery, branch, head.commit.id);
      auditId = (await beginWorkbenchMutation({ link, actor: request.authUser?.username ?? "owner", toolName: "create_pull_request", branch, started })).operationId;
      const existing = findReusableDeliveryPullRequest(await client.listPullRequests(link.owner, link.repository, "all"), branch, link.defaultBranch, head.commit.id);
      const pullRequest = existing ?? await client.createPullRequest(link.owner, link.repository, { title: parsed.data.title, body: parsed.data.body, head: branch, base: link.defaultBranch });
      let updatedDelivery = await openFeatureDeliveryPullRequest(link.projectId, parsed.data.deliveryId, { number: pullRequest.number, url: pullRequest.html_url, title: pullRequest.title }, request.authUser?.username ?? "owner");
      if (pullRequest.merged) updatedDelivery = await reconcileFeatureDeliveryPullRequest({ owner: link.owner, repository: link.repository, number: pullRequest.number, state: "closed", merged: true, mergeCommitSha: pullRequest.merge_commit_sha, mergedAt: pullRequest.merged_at, headSha: pullRequest.head.sha, actor: request.authUser?.username ?? "owner" }) ?? updatedDelivery;
      await finishWorkbenchMutation(auditId, "succeeded", started);
      return reply.status(201).send(successEnvelope({ repository: link.fullName, pullRequest, delivery: updatedDelivery, validationPolicy }, getRequestId(request)));
    } catch (error) {
      const failure = integrationError(error); const deniedOutcome = failure.status === 403 ? "denied" : "failed";
      if (auditId) await finishWorkbenchMutation(auditId, deniedOutcome, started, failure.code).catch(() => undefined);
      else await recordWorkbenchAudit({ link, actor: request.authUser?.username ?? "owner", toolName: "create_pull_request", branch: parsed.data.branch, outcome: deniedOutcome, errorCode: failure.code, started }).catch(() => undefined);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/gitea/pull-requests/:number/merge", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = mergePullRequestSchema.safeParse(request.body);
    const number = Number((request.params as { number: string }).number);
    if (!parsed.success || !Number.isInteger(number) || number < 1) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A delivery, pull request, exact head SHA and supported merge method are required", getRequestId(request)));
    const projectId = (request.params as { projectId: string }).projectId;
    const started = Date.now(); let link: LinkedRepository | undefined; let auditId: string | undefined;
    try {
      const delivery = await getFeatureDelivery(projectId, parsed.data.deliveryId);
      link = await requireWorkbenchLink(projectId, true, delivery.spec.repositoryId);
      if (!delivery.spec.branch || delivery.approvalState !== "approved" || delivery.spec.status !== "pull_request_open" || delivery.spec.pullRequest?.number !== number) throw new Error("FEATURE_DELIVERY_MERGE_FORBIDDEN");
      const branch = assertProjectBrainBranch(delivery.spec.branch, link.defaultBranch);
      const client = getGiteaClient(env); const pullRequest = await client.getPullRequest(link.owner, link.repository, number);
      if (pullRequest.head.ref !== branch || pullRequest.base.ref !== link.defaultBranch || pullRequest.head.sha !== parsed.data.expectedHeadSha) throw new Error("FEATURE_DELIVERY_MERGE_HEAD_CONFLICT");
      if (pullRequest.merged || pullRequest.state !== "open" || pullRequest.draft === true || pullRequest.mergeable === false) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_NOT_READY");
      const head = await client.getBranch(link.owner, link.repository, branch);
      if (head.commit.id !== parsed.data.expectedHeadSha) throw new Error("FEATURE_DELIVERY_MERGE_HEAD_CONFLICT");
      const validationPolicy = await validateDeliveryForMerge(env, client, link, delivery, branch, parsed.data.expectedHeadSha, number);
      const mergeReadyPullRequest = await client.getPullRequest(link.owner, link.repository, number);
      const mergeReadyHead = await client.getBranch(link.owner, link.repository, branch);
      if (mergeReadyPullRequest.state !== "open" || mergeReadyPullRequest.merged || mergeReadyPullRequest.head.ref !== branch || mergeReadyPullRequest.base.ref !== link.defaultBranch || mergeReadyPullRequest.head.sha !== parsed.data.expectedHeadSha || mergeReadyHead.commit.id !== parsed.data.expectedHeadSha) throw new Error("FEATURE_DELIVERY_MERGE_HEAD_CONFLICT");
      if (mergeReadyPullRequest.draft === true || mergeReadyPullRequest.mergeable === false) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_NOT_READY");
      auditId = (await beginWorkbenchMutation({ link, actor: request.authUser?.username ?? "owner", toolName: "merge_pull_request", branch, started })).operationId;
      if (validationPolicy.validationMode === "protected_source") {
        const finalPolicy = await validateDeliveryForMerge(env, client, link, delivery, branch, parsed.data.expectedHeadSha, number);
        if (finalPolicy.policySha256 !== validationPolicy.policySha256 || finalPolicy.baseSha !== validationPolicy.baseSha
            || finalPolicy.repositoryId !== validationPolicy.repositoryId || finalPolicy.owner !== validationPolicy.owner
            || finalPolicy.name !== validationPolicy.name || finalPolicy.defaultBranch !== validationPolicy.defaultBranch) throw new Error("FEATURE_DELIVERY_MERGE_HEAD_CONFLICT");
      }
      let merged: Awaited<ReturnType<typeof client.getPullRequest>>;
      try {
        await client.mergePullRequest(link.owner, link.repository, number, { method: parsed.data.method, headCommitId: parsed.data.expectedHeadSha });
        merged = await client.getPullRequest(link.owner, link.repository, number);
      } catch {
        throw new Error("FEATURE_DELIVERY_MERGE_UNCONFIRMED");
      }
      const validMergeCommit = typeof merged.merge_commit_sha === "string" && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(merged.merge_commit_sha);
      if (!merged.merged || merged.number !== number || merged.head.ref !== branch || merged.base.ref !== link.defaultBranch
          || merged.head.sha !== parsed.data.expectedHeadSha || !validMergeCommit || !merged.merged_at) throw new Error("FEATURE_DELIVERY_MERGE_UNCONFIRMED");
      let reconciled: Awaited<ReturnType<typeof reconcileFeatureDeliveryPullRequest>>;
      try {
        reconciled = await reconcileFeatureDeliveryPullRequest({ owner: link.owner, repository: link.repository, number, state: "closed", merged: true, mergedAt: merged.merged_at, mergeCommitSha: merged.merge_commit_sha!, headSha: merged.head.sha, actor: request.authUser?.username ?? "owner" });
      } catch {
        throw new Error("FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED");
      }
      if (!reconciled) throw new Error("FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED");
      if (validationPolicy.validationMode === "protected_source") {
        try {
          if (!validationPolicy.repositoryId || !validationPolicy.policySha256 || !validationPolicy.baseSha) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_INVALID");
          await recordFeatureDeliverySourceReviewEvidence({
            owner: link.owner, repository: link.repository, repositoryId: validationPolicy.repositoryId, policySha256: validationPolicy.policySha256,
            branch, defaultBranch: link.defaultBranch, baseSha: validationPolicy.baseSha, pullRequestNumber: number,
            headSha: merged.head.sha, mergeCommitSha: merged.merge_commit_sha!, mergedAt: merged.merged_at, actor: request.authUser?.username ?? "owner",
          });
          reconciled = await getFeatureDelivery(projectId, parsed.data.deliveryId);
        } catch {
          throw new Error("FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED");
        }
      }
      const verification = await queueFindingVerificationForDelivery(env, projectId, parsed.data.deliveryId).catch(() => undefined);
      const { branchDeleted, branchCleanupError } = await cleanupDeliveryBranch(client, link, branch, parsed.data.expectedHeadSha, parsed.data.deleteBranch);
      await finishWorkbenchMutation(auditId, "succeeded", started);
      return successEnvelope({ repository: link.fullName, validationPolicy, pullRequest: merged, delivery: reconciled, branchDeleted, branchCleanupError, verificationQueued: Boolean(verification) }, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error); const deniedOutcome = failure.status === 403 ? "denied" : "failed";
      if (auditId) await finishWorkbenchMutation(auditId, deniedOutcome, started, failure.code,
        ["FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED", "FEATURE_DELIVERY_MERGE_UNCONFIRMED"].includes(failure.code) ? "unknown" : undefined).catch(() => undefined);
      else await recordWorkbenchAudit({ link, actor: request.authUser?.username ?? "owner", toolName: "merge_pull_request", outcome: deniedOutcome, errorCode: failure.code, started }).catch(() => undefined);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.put("/api/projects/:projectId/gitea", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const parsed = linkSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("VALIDATION_ERROR", "A valid owner/repository and access mode are required", getRequestId(request)));
    try {
      const projectId = (request.params as { projectId: string }).projectId;
      const link = await linkRepository(env, projectId, parsed.data.repository, parsed.data.accessMode, request.authUser?.username ?? "owner", { role: parsed.data.role, isPrimary: parsed.data.isPrimary, transfer: parsed.data.transfer });
      return successEnvelope(link, getRequestId(request));
    } catch (error) {
      const failure = integrationError(error);
      return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request)));
    }
  });

  app.post("/api/projects/:projectId/feature-deliveries/:deliveryId/reconcile", async (request, reply) => {
    try {
      const projectId = (request.params as { projectId: string; deliveryId: string }).projectId;
      const deliveryId = (request.params as { projectId: string; deliveryId: string }).deliveryId;
      const delivery = await getFeatureDelivery(projectId, deliveryId); const pullRequestNumber = delivery.spec.pullRequest?.number;
      if (!pullRequestNumber) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_NOT_FOUND");
      const link = await requireWorkbenchLink(projectId, false, delivery.spec.repositoryId); const pullRequest = (await getGiteaClient(env).listPullRequests(link.owner, link.repository, "all")).find((item) => item.number === pullRequestNumber);
      if (!pullRequest) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_NOT_FOUND");
      const reconciled = await reconcileFeatureDeliveryPullRequest({ owner: link.owner, repository: link.repository, number: pullRequest.number, state: pullRequest.state === "open" ? "open" : "closed", merged: pullRequest.merged, mergeCommitSha: pullRequest.merge_commit_sha, mergedAt: pullRequest.merged_at, headSha: pullRequest.head.sha, actor: request.authUser?.username ?? "owner" });
      return successEnvelope({ delivery: reconciled, pullRequest }, getRequestId(request));
    } catch (error) { const failure = integrationError(error); return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request))); }
  });

  app.post("/api/projects/:projectId/feature-deliveries/:deliveryId/validation/sync", async (request, reply) => {
    try {
      const { projectId, deliveryId } = request.params as { projectId: string; deliveryId: string };
      const delivery = await getFeatureDelivery(projectId, deliveryId);
      if (!delivery.spec.branch || delivery.approvalState !== "approved" || !["executing", "validating", "pull_request_open"].includes(delivery.spec.status)) throw new Error("FEATURE_DELIVERY_PROGRESS_FORBIDDEN");
      const link = await requireWorkbenchLink(projectId, false, delivery.spec.repositoryId); const client = getGiteaClient(env);
      const branch = assertProjectBrainBranch(delivery.spec.branch, link.defaultBranch); const head = await client.getBranch(link.owner, link.repository, branch);
      const validationPolicy = await resolveDeliveryMergePolicy(env, client, link);
      if (validationPolicy.validationMode === "protected_source") return successEnvelope({ validationPolicy, branch, headSha: head.commit.id, runs: [], successful: null, validationWorkflowRequired: false, delivery }, getRequestId(request));
      const response = await client.listActionRuns(link.owner, link.repository, { branch, headSha: head.commit.id, limit: 30 });
      assertSuccessfulActionRuns(response.workflow_runs, branch, head.commit.id);
      const run = successfulFullActionRun(response.workflow_runs, branch, head.commit.id);
      const evidence = { provider: "gitea_actions" as const, runId: run.id, runNumber: run.run_number, url: run.html_url, workflowPath: run.path, headSha: run.head_sha, conclusion: "success" as const, verifiedAt: new Date().toISOString() };
      return successEnvelope({ run, delivery: await recordFeatureDeliveryActionValidation(projectId, deliveryId, evidence, request.authUser?.username ?? "owner") }, getRequestId(request));
    } catch (error) { const failure = integrationError(error); return reply.status(failure.status).send(errorEnvelope(failure.code, failure.message, getRequestId(request))); }
  });

  app.delete("/api/projects/:projectId/gitea", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const removed = await unlinkRepository((request.params as { projectId: string }).projectId);
    if (!removed) return reply.status(404).send(errorEnvelope("GITEA_LINK_NOT_FOUND", "No Gitea repository is linked to this project", getRequestId(request)));
    return successEnvelope({ removed: true }, getRequestId(request));
  });

  app.delete("/api/projects/:projectId/gitea/repositories/:repositoryLinkId", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    const { projectId, repositoryLinkId } = request.params as { projectId: string; repositoryLinkId: string };
    const removed = await unlinkRepositoryById(projectId, repositoryLinkId);
    if (!removed) return reply.status(404).send(errorEnvelope("GITEA_LINK_NOT_FOUND", "Repository link not found", getRequestId(request)));
    return successEnvelope({ removed: true }, getRequestId(request));
  });

  app.get("/api/integrations/gitea/audit", async (request, reply) => {
    const denied = ownerOnly(request, reply, getRequestId(request)); if (denied) return denied;
    return successEnvelope(await prisma.mcpAuditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 }), getRequestId(request));
  });
};
