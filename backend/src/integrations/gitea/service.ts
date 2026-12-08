import { randomUUID } from "node:crypto";
import { loadEnv, type AppEnv } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import { GiteaApiError, GiteaClient } from "./client.js";

export const PROJECTBRAIN_GITEA_WEBHOOK_EVENTS = ["push", "pull_request", "issues", "issue_comment"] as const;

export type LinkedRepository = {
  id: string;
  projectId: string;
  projectSlug: string;
  projectName: string;
  owner: string;
  repository: string;
  fullName: string;
  defaultBranch: string;
  accessMode: "read_only" | "read_write";
  role: "primary" | "frontend" | "backend" | "infra" | "docs" | "shared" | "other";
  isPrimary: boolean;
  syncStatus: "unverified" | "ready" | "degraded" | "unavailable";
  capabilities?: Record<string, unknown>;
  lastVerifiedAt?: string;
  lastSyncAt?: string;
  htmlUrl?: string;
};

export class GiteaRepositoryOwnershipConflictError extends Error {
  readonly code = "GITEA_REPOSITORY_ALREADY_LINKED";

  constructor(
    readonly repositoryFullName: string,
    readonly sourceProjectId: string,
    readonly sourceProjectName: string,
  ) {
    super("GITEA_REPOSITORY_ALREADY_LINKED");
    this.name = "GiteaRepositoryOwnershipConflictError";
  }
}

export class GiteaRepositoryTransferBlockedError extends Error {
  readonly code = "GITEA_REPOSITORY_TRANSFER_BLOCKED";

  constructor(
    readonly repositoryFullName: string,
    readonly deliveryRunCount: number,
  ) {
    super("GITEA_REPOSITORY_TRANSFER_BLOCKED");
    this.name = "GiteaRepositoryTransferBlockedError";
  }
}

export const assertExplicitRepositoryTransfer = (
  existing: { projectId: string; project: { name: string } } | null | undefined,
  targetProjectId: string,
  repositoryFullName: string,
  transfer: boolean,
) => {
  if (existing && existing.projectId !== targetProjectId && !transfer) {
    throw new GiteaRepositoryOwnershipConflictError(repositoryFullName, existing.projectId, existing.project.name);
  }
};

export const assertRepositoryTransferHasNoDeliveryHistory = (
  repositoryFullName: string,
  deliveryRunCount: number,
) => {
  if (deliveryRunCount > 0) {
    throw new GiteaRepositoryTransferBlockedError(repositoryFullName, deliveryRunCount);
  }
};

type UnlinkContext = { env?: AppEnv; actor?: string };

const serviceErrorCode = (error: unknown) =>
  error instanceof GiteaApiError ? error.code : error instanceof Error ? error.message : "GITEA_INTEGRATION_FAILED";

const webhookUrlForEnv = (env: AppEnv) =>
  env.PROJECTBRAIN_PUBLIC_URL ? `${env.PROJECTBRAIN_PUBLIC_URL.replace(/\/$/, "")}/api/integrations/gitea/webhook` : undefined;

const jsonObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export const getGiteaClient = (env: AppEnv): GiteaClient => {
  if (!env.PROJECTBRAIN_GITEA_URL || !env.PROJECTBRAIN_GITEA_TOKEN) throw new Error("GITEA_NOT_CONFIGURED");
  return new GiteaClient(env.PROJECTBRAIN_GITEA_URL, env.PROJECTBRAIN_GITEA_TOKEN);
};

export const getGiteaIssueClient = (env: AppEnv): GiteaClient => {
  if (!env.PROJECTBRAIN_GITEA_URL || !(env.PROJECTBRAIN_GITEA_WRITE_TOKEN || env.PROJECTBRAIN_GITEA_TOKEN)) throw new Error("GITEA_NOT_CONFIGURED");
  return new GiteaClient(env.PROJECTBRAIN_GITEA_URL, env.PROJECTBRAIN_GITEA_WRITE_TOKEN || env.PROJECTBRAIN_GITEA_TOKEN!);
};

const serializeLink = (link: {
  id: string; projectId: string; owner: string; repository: string; defaultBranch: string;
  accessMode: "read_only" | "read_write";
  role: LinkedRepository["role"]; isPrimary: boolean; syncStatus: LinkedRepository["syncStatus"];
  capabilitiesJson: unknown; lastVerifiedAt: Date | null; lastSyncAt: Date | null;
  project: { slug: string; name: string };
}, htmlUrl?: string): LinkedRepository => ({
  id: link.id,
  projectId: link.projectId,
  projectSlug: link.project.slug,
  projectName: link.project.name,
  owner: link.owner,
  repository: link.repository,
  fullName: `${link.owner}/${link.repository}`,
  defaultBranch: link.defaultBranch,
  accessMode: link.accessMode,
  role: link.role,
  isPrimary: link.isPrimary,
  syncStatus: link.syncStatus,
  ...(link.capabilitiesJson && typeof link.capabilitiesJson === "object" && !Array.isArray(link.capabilitiesJson)
    ? { capabilities: link.capabilitiesJson as Record<string, unknown> }
    : {}),
  ...(link.lastVerifiedAt ? { lastVerifiedAt: link.lastVerifiedAt.toISOString() } : {}),
  ...(link.lastSyncAt ? { lastSyncAt: link.lastSyncAt.toISOString() } : {}),
  ...(htmlUrl ? { htmlUrl } : {}),
});

export const listLinkedRepositories = async (): Promise<LinkedRepository[]> => {
  const links = await prisma.giteaRepositoryLink.findMany({ include: { project: { select: { slug: true, name: true } } }, orderBy: { updatedAt: "desc" } });
  return links.map((link) => serializeLink(link));
};

export const getLinkedRepository = async (projectId: string): Promise<LinkedRepository | undefined> => {
  const link = await prisma.giteaRepositoryLink.findFirst({
    where: { project: { OR: [{ id: projectId }, { slug: projectId }] } },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    include: { project: { select: { slug: true, name: true } } },
  });
  return link ? serializeLink(link) : undefined;
};

export const listProjectRepositories = async (projectId: string): Promise<LinkedRepository[]> => {
  const links = await prisma.giteaRepositoryLink.findMany({
    where: { project: { OR: [{ id: projectId }, { slug: projectId }] } },
    include: { project: { select: { slug: true, name: true } } },
    orderBy: [{ isPrimary: "desc" }, { role: "asc" }, { createdAt: "asc" }],
  });
  return links.map((link) => serializeLink(link));
};

export const linkRepository = async (
  env: AppEnv,
  projectId: string,
  fullName: string,
  accessMode: "read_only" | "read_write",
  linkedBy: string,
  options: { role?: LinkedRepository["role"]; isPrimary?: boolean; transfer?: boolean } = {},
): Promise<LinkedRepository> => {
  const [owner, repository, ...rest] = fullName.split("/");
  if (!owner || !repository || rest.length) throw new Error("GITEA_REPOSITORY_INVALID");
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectId }, { slug: projectId }] }, select: { id: true } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const remote = await getGiteaClient(env).getRepository(owner, repository);
  const writeRemote = accessMode === "read_write" && env.PROJECTBRAIN_GITEA_WRITE_TOKEN && !remote.permissions?.push && !remote.permissions?.admin
    ? await getGiteaIssueClient(env).getRepository(owner, repository)
    : remote;
  if (accessMode === "read_write" && (!writeRemote.permissions?.push && !writeRemote.permissions?.admin)) throw new Error("GITEA_WRITE_ACCESS_REQUIRED");

  const [existingCount, existingLink] = await Promise.all([
    prisma.giteaRepositoryLink.count({ where: { projectId: project.id } }),
    prisma.giteaRepositoryLink.findUnique({
      where: { owner_repository: { owner, repository } },
      select: { id: true, projectId: true, isPrimary: true, role: true, capabilitiesJson: true, project: { select: { name: true } } },
    }),
  ]);
  assertExplicitRepositoryTransfer(existingLink, project.id, fullName, options.transfer === true);
  const isTransfer = Boolean(existingLink && existingLink.projectId !== project.id);
  if (existingLink && isTransfer && options.transfer === true) {
    const deliveryRunCount = await prisma.deliveryRun.count({ where: { repositoryLinkId: existingLink.id } });
    assertRepositoryTransferHasNoDeliveryHistory(fullName, deliveryRunCount);
  }
  const isPrimary = options.isPrimary ?? (existingLink?.projectId === project.id ? existingLink.isPrimary : existingCount === 0);
  const role = options.role ?? (isPrimary ? "primary" : existingLink?.projectId === project.id ? existingLink.role : "other");
  const previousCapabilities = jsonObject(existingLink?.capabilitiesJson);
  const desiredWebhookEvents = [...PROJECTBRAIN_GITEA_WEBHOOK_EVENTS];
  let webhookConfigured = previousCapabilities.webhookConfigured === true;
  let webhookId = typeof previousCapabilities.webhookId === "number" ? previousCapabilities.webhookId : undefined;
  let webhookUrl = typeof previousCapabilities.webhookUrl === "string" ? previousCapabilities.webhookUrl : undefined;
  let webhookEvents = Array.isArray(previousCapabilities.webhookEvents)
    ? previousCapabilities.webhookEvents.filter((event): event is string => typeof event === "string")
    : [];
  let externalOperationId: string | undefined;
  let externalOperationAction: string | undefined;
  let remoteMutationReturned = false;
  const externalStarted = Date.now();

  try {
    if (env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET && env.PROJECTBRAIN_PUBLIC_URL) {
      const client = getGiteaIssueClient(env);
      webhookUrl = webhookUrlForEnv(env)!;
      const hooks = await client.listRepositoryWebhooks(owner, repository);
      const existingHook = hooks.find((hook) => hook.config.url === webhookUrl);
      const needsMutation = !existingHook || !existingHook.active || desiredWebhookEvents.some((event) => !existingHook.events?.includes(event));
      if (needsMutation) {
        externalOperationAction = existingHook ? "gitea.webhook.update" : "gitea.webhook.create";
        const prepared = await prepareExternalOperation({
          projectId: project.id,
          actor: linkedBy,
          action: externalOperationAction,
          target: { repository: fullName, webhookId: existingHook?.id, webhookUrl, events: desiredWebhookEvents },
        });
        externalOperationId = prepared.operationId;
        await markExternalOperationExecuting(externalOperationId);
        const hook = existingHook
          ? await client.editRepositoryWebhook(owner, repository, existingHook.id, { url: webhookUrl, secret: env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET, events: desiredWebhookEvents })
          : await client.createRepositoryWebhook(owner, repository, { url: webhookUrl, secret: env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET, events: desiredWebhookEvents });
        remoteMutationReturned = true;
        webhookId = hook.id;
      } else {
        webhookId = existingHook.id;
      }
      webhookConfigured = true;
      webhookEvents = desiredWebhookEvents;
    }

    const capabilitiesJson = {
      ...previousCapabilities,
      canPush: Boolean(writeRemote.permissions?.push || writeRemote.permissions?.admin),
      actions: previousCapabilities.actions ?? "unknown",
      webhookConfigured,
      webhookEvents,
      ...(webhookId ? { webhookId } : {}),
      ...(webhookUrl ? { webhookUrl } : {}),
    };
    const link = await prisma.$transaction(async (tx) => {
      if (isPrimary) await tx.giteaRepositoryLink.updateMany({ where: { projectId: project.id }, data: { isPrimary: false } });
      const updatedLink = await tx.giteaRepositoryLink.upsert({
        where: { owner_repository: { owner, repository } },
        create: {
          projectId: project.id, owner, repository, defaultBranch: remote.default_branch, accessMode,
          role, isPrimary, syncStatus: "ready",
          capabilitiesJson: capabilitiesJson as never,
          linkedBy, lastVerifiedAt: new Date(), lastSyncAt: new Date(),
        },
        update: {
          projectId: project.id, defaultBranch: remote.default_branch, accessMode,
          role, isPrimary, syncStatus: "ready",
          capabilitiesJson: capabilitiesJson as never,
          linkedBy, lastVerifiedAt: new Date(), lastSyncAt: new Date(),
        },
        include: { project: { select: { slug: true, name: true } } },
      });
      if (existingLink?.projectId !== project.id && existingLink?.isPrimary) {
        const replacement = await tx.giteaRepositoryLink.findFirst({ where: { projectId: existingLink.projectId }, orderBy: { createdAt: "asc" } });
        if (replacement) {
          await tx.giteaRepositoryLink.update({
            where: { id: replacement.id },
            data: { isPrimary: true, role: replacement.role === "other" ? "primary" : replacement.role },
          });
        }
      }
      if (existingLink && isTransfer) {
        await tx.repositoryFinding.updateMany({ where: { repositoryLinkId: existingLink.id }, data: { projectId: project.id } });
        await tx.portfolioRepository.updateMany({
          where: { owner, repository },
          data: { projectId: project.id, status: "onboarded", exclusionReason: null, excludedAt: null, onboardedAt: new Date() },
        });
      }
      return updatedLink;
    });

    if (externalOperationId) {
      await finishExternalOperation(externalOperationId, { status: "succeeded", result: { repository: fullName, webhookId, webhookUrl } });
      await recordMcpAudit({
        operationId: externalOperationId, projectId: project.id, actor: linkedBy,
        toolName: externalOperationAction!, repository: fullName, outcome: "succeeded", durationMs: Date.now() - externalStarted,
        metadata: { webhookId, webhookUrl },
      }).catch(() => undefined);
    }
    return serializeLink(link, remote.html_url);
  } catch (error) {
    const code = serviceErrorCode(error);
    if (externalOperationId) {
      await finishExternalOperation(externalOperationId, { status: remoteMutationReturned ? "unknown" : "failed", errorCode: code }).catch(() => undefined);
      await recordMcpAudit({
        operationId: externalOperationId, projectId: project.id, actor: linkedBy,
        toolName: externalOperationAction ?? "gitea.webhook.align", repository: fullName,
        outcome: "failed", errorCode: code, durationMs: Date.now() - externalStarted,
      }).catch(() => undefined);
    }
    throw error;
  }
};

export const unlinkRepository = async (projectId: string, context: UnlinkContext = {}): Promise<boolean> => {
  const env = context.env ?? loadEnv();
  const actor = context.actor ?? "owner";
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectId }, { slug: projectId }] }, select: { id: true } });
  if (!project) return false;
  const primary = await prisma.giteaRepositoryLink.findFirst({ where: { projectId: project.id }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
  if (!primary) return false;
  return unlinkRepositoryById(project.id, primary.id, { env, actor });
};

export const unlinkRepositoryById = async (projectId: string, repositoryLinkId: string, context: UnlinkContext = {}): Promise<boolean> => {
  const env = context.env ?? loadEnv();
  const actor = context.actor ?? "owner";
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectId }, { slug: projectId }] }, select: { id: true } });
  if (!project) return false;
  const link = await prisma.giteaRepositoryLink.findFirst({ where: { id: repositoryLinkId, projectId: project.id } });
  if (!link) return false;

  const fullName = `${link.owner}/${link.repository}`;
  const capabilities = jsonObject(link.capabilitiesJson);
  const recordedWebhookId = typeof capabilities.webhookId === "number" ? capabilities.webhookId : undefined;
  const recordedWebhookUrl = typeof capabilities.webhookUrl === "string" ? capabilities.webhookUrl : undefined;
  const expectedWebhookUrl = recordedWebhookUrl ?? webhookUrlForEnv(env);
  let webhookId = recordedWebhookId;
  let externalOperationId: string | undefined;
  let remoteMutationReturned = false;
  const started = Date.now();

  try {
    if (!webhookId && expectedWebhookUrl) {
      const hooks = await getGiteaIssueClient(env).listRepositoryWebhooks(link.owner, link.repository);
      webhookId = hooks.find((hook) => hook.config.url === expectedWebhookUrl)?.id;
    }
    if (!webhookId && capabilities.webhookConfigured === true && !expectedWebhookUrl) {
      throw new Error("GITEA_WEBHOOK_CLEANUP_UNAVAILABLE");
    }

    if (webhookId) {
      const prepared = await prepareExternalOperation({
        projectId: project.id,
        actor,
        action: "gitea.webhook.delete",
        target: { repository: fullName, webhookId, webhookUrl: expectedWebhookUrl },
      });
      externalOperationId = prepared.operationId;
      await markExternalOperationExecuting(externalOperationId);
      try {
        await getGiteaIssueClient(env).deleteRepositoryWebhook(link.owner, link.repository, webhookId);
        remoteMutationReturned = true;
      } catch (error) {
        if (!(error instanceof GiteaApiError && error.status === 404)) throw error;
        remoteMutationReturned = true;
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.giteaRepositoryLink.delete({ where: { id: link.id } });
      if (link.isPrimary) {
        const replacement = await tx.giteaRepositoryLink.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "asc" } });
        if (replacement) await tx.giteaRepositoryLink.update({ where: { id: replacement.id }, data: { isPrimary: true, role: replacement.role === "other" ? "primary" : replacement.role } });
      }
    });

    if (externalOperationId) {
      await finishExternalOperation(externalOperationId, { status: "succeeded", result: { repository: fullName, webhookId, webhookUrl: expectedWebhookUrl, linkRemoved: true } });
      await recordMcpAudit({
        operationId: externalOperationId, projectId: project.id, actor, toolName: "gitea.webhook.delete",
        repository: fullName, outcome: "succeeded", durationMs: Date.now() - started, metadata: { webhookId, linkRemoved: true },
      }).catch(() => undefined);
    } else {
      await recordMcpAudit({ projectId: project.id, actor, toolName: "gitea.repository.unlink", repository: fullName, outcome: "succeeded", durationMs: Date.now() - started }).catch(() => undefined);
    }
    return true;
  } catch (error) {
    const code = serviceErrorCode(error);
    if (externalOperationId) {
      await finishExternalOperation(externalOperationId, { status: remoteMutationReturned ? "unknown" : "failed", errorCode: code }).catch(() => undefined);
      await recordMcpAudit({
        operationId: externalOperationId, projectId: project.id, actor, toolName: "gitea.webhook.delete",
        repository: fullName, outcome: "failed", errorCode: code, durationMs: Date.now() - started,
      }).catch(() => undefined);
    } else {
      await recordMcpAudit({ projectId: project.id, actor, toolName: "gitea.repository.unlink", repository: fullName, outcome: "failed", errorCode: code, durationMs: Date.now() - started }).catch(() => undefined);
    }
    throw error;
  }
};

export const recordMcpAudit = async (input: {
  operationId?: string;
  projectId?: string; actor: string; toolName: string; repository?: string; branch?: string;
  outcome: "succeeded" | "failed" | "denied"; errorCode?: string; durationMs: number; metadata?: Record<string, unknown>;
}) => prisma.mcpAuditEvent.create({ data: {
  operationId: input.operationId ?? randomUUID(), projectId: input.projectId, actor: input.actor, toolName: input.toolName,
  repository: input.repository, branch: input.branch, outcome: input.outcome, errorCode: input.errorCode,
  durationMs: input.durationMs, metadataJson: input.metadata as never,
} });

export const prepareExternalOperation = async (input: {
  projectId: string; actor: string; action: string; target: Record<string, unknown>;
}) => {
  const operationId = randomUUID();
  const operation = await prisma.$transaction(async (tx) => {
    const row = await tx.externalOperation.create({ data: {
      operationId, projectId: input.projectId, actor: input.actor, action: input.action,
      targetJson: input.target as never,
    } });
    await tx.outboxEvent.create({ data: {
      eventId: randomUUID(), projectId: input.projectId, aggregateType: "external_operation",
      aggregateId: row.id, eventType: "external_operation.prepared",
      payloadJson: { operationId, actor: input.actor, action: input.action, target: input.target } as never,
    } });
    return row;
  });
  return operation;
};

export const markExternalOperationExecuting = async (operationId: string) =>
  prisma.externalOperation.update({ where: { operationId }, data: { status: "executing", startedAt: new Date() } });

export const finishExternalOperation = async (operationId: string, input: {
  status: "succeeded" | "failed" | "unknown"; result?: Record<string, unknown>; errorCode?: string;
}) => prisma.$transaction(async (tx) => {
  const row = await tx.externalOperation.update({ where: { operationId }, data: {
    status: input.status, resultJson: input.result as never, errorCode: input.errorCode, completedAt: new Date(),
  } });
  await tx.outboxEvent.create({ data: {
    eventId: randomUUID(), projectId: row.projectId, aggregateType: "external_operation",
    aggregateId: row.id, eventType: `external_operation.${input.status}`,
    payloadJson: { operationId, errorCode: input.errorCode } as never,
  } });
  return row;
});
