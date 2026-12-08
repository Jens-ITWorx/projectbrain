import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { GiteaApiError } from "../integrations/gitea/client.js";
import {
  finishExternalOperation,
  getGiteaClient,
  linkRepository,
  markExternalOperationExecuting,
  prepareExternalOperation,
  recordMcpAudit,
  type LinkedRepository,
} from "../integrations/gitea/service.js";

export const PROJECT_REPOSITORY_PROVISION_ACTION = "gitea.repository.create";
const RETRYABLE_OPERATION_STATUSES = new Set(["prepared", "executing", "failed", "unknown"]);
const EXECUTING_STALE_AFTER_MS = 5 * 60_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const existingRepositoryFromProjectSetup = (setupState: unknown): string | undefined => {
  if (!isRecord(setupState) || !isRecord(setupState.firstRun)) return undefined;
  const profile = setupState.firstRun.repositoryProfile;
  if (!isRecord(profile) || typeof profile.repository !== "string") return undefined;
  const repository = profile.repository.trim();
  return repository.includes("/") ? repository : undefined;
};

export const projectSlugFromInput = (id: string | undefined, name: string) =>
  (id || name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "project";

export const giteaRepositoryNameForProject = (slug: string) =>
  slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 100) || "project";

export const giteaRepositoryNameCandidate = (base: string, index: number) => {
  if (index <= 1) return base;
  const suffix = `-${index}`;
  return `${base.slice(0, 100 - suffix.length)}${suffix}`;
};

const errorCode = (error: unknown) =>
  error instanceof GiteaApiError ? error.code : error instanceof Error ? error.message : "GITEA_REPOSITORY_PROVISIONING_FAILED";

const operationCanRetry = (operation: { status: string; errorCode: string | null; updatedAt: Date }, now = Date.now()) =>
  RETRYABLE_OPERATION_STATUSES.has(operation.status)
  && (operation.status !== "executing" || now - operation.updatedAt.getTime() >= EXECUTING_STALE_AFTER_MS);

const operationRepositoryName = (target: unknown) =>
  isRecord(target) && typeof target.repositoryName === "string" ? target.repositoryName : undefined;

const findAvailableRepositoryName = async (client: ReturnType<typeof getGiteaClient>, owner: string, base: string) => {
  for (let index = 1; index <= 25; index += 1) {
    const candidate = giteaRepositoryNameCandidate(base, index);
    try {
      await client.getRepository(owner, candidate);
    } catch (error) {
      if (error instanceof GiteaApiError && error.status === 404) return candidate;
      throw error;
    }
  }
  throw new Error("GITEA_REPOSITORY_NAME_EXHAUSTED");
};

const latestProvisioningOperation = (projectId: string) => prisma.externalOperation.findFirst({
  where: { projectId, action: PROJECT_REPOSITORY_PROVISION_ACTION },
  orderBy: { createdAt: "desc" },
  select: { id: true, status: true, errorCode: true, updatedAt: true, targetJson: true },
});

export const hasProjectRepositoryProvisioning = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }] },
    select: { id: true },
  });
  if (!project) return false;
  return Boolean(await latestProvisioningOperation(project.id));
};

export type ProjectRepositoryProvisioningResult = {
  status: "ready";
  created: boolean;
  repository: LinkedRepository;
};

export const provisionProjectRepository = async (
  env: AppEnv,
  projectIdOrSlug: string,
  actor: string,
): Promise<ProjectRepositoryProvisioningResult> => {
  const project = await prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }] },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      giteaRepositories: { select: { id: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 },
    },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  if (project.giteaRepositories.length) {
    const linked = await linkRepositoryForExistingProject(project.id);
    if (!linked) throw new Error("GITEA_REPOSITORY_LINK_NOT_FOUND");
    return { status: "ready", created: false, repository: linked };
  }

  const baseRepositoryName = giteaRepositoryNameForProject(project.slug);
  const previous = await latestProvisioningOperation(project.id);
  const mayReusePreviousRemote = Boolean(previous && operationCanRetry(previous));
  const prepared = await prepareExternalOperation({
    projectId: project.id,
    actor,
    action: PROJECT_REPOSITORY_PROVISION_ACTION,
    target: { repositoryName: baseRepositoryName, selection: "first_available", visibility: "private", defaultBranch: "main" },
  });
  const startedAt = Date.now();
  let fullName = baseRepositoryName;
  let remoteMutationReturned = false;

  try {
    await markExternalOperationExecuting(prepared.operationId);
    const client = getGiteaClient(env);
    const identity = await client.getCurrentUser();
    const repositoryName = mayReusePreviousRemote
      ? operationRepositoryName(previous?.targetJson) ?? baseRepositoryName
      : await findAvailableRepositoryName(client, identity.login, baseRepositoryName);
    await prisma.externalOperation.update({
      where: { operationId: prepared.operationId },
      data: { targetJson: { repositoryName, selection: "first_available", visibility: "private", defaultBranch: "main" } },
    });
    fullName = `${identity.login}/${repositoryName}`;
    let remote;

    if (mayReusePreviousRemote) {
      try {
        remote = await client.getRepository(identity.login, repositoryName);
      } catch (error) {
        if (!(error instanceof GiteaApiError && error.status === 404)) throw error;
      }
    }

    if (!remote) {
      try {
        remote = await client.createRepository({
          name: repositoryName,
          description: project.description,
          private: true,
          autoInit: true,
          defaultBranch: "main",
        });
        remoteMutationReturned = true;
      } catch (error) {
        if (error instanceof GiteaApiError && error.status === 409) {
          if (!mayReusePreviousRemote) throw new Error("GITEA_REPOSITORY_NAME_CONFLICT", { cause: error });
          remote = await client.getRepository(identity.login, repositoryName);
        } else {
          throw error;
        }
      }
    }

    fullName = remote.full_name || `${identity.login}/${remote.name}`;
    const link = await linkRepository(env, project.id, fullName, "read_write", actor, { role: "primary", isPrimary: true });
    const now = new Date();
    await prisma.portfolioRepository.upsert({
      where: { owner_repository: { owner: link.owner, repository: link.repository } },
      create: {
        owner: link.owner,
        repository: link.repository,
        projectId: project.id,
        description: project.description,
        defaultBranch: link.defaultBranch,
        htmlUrl: link.htmlUrl,
        private: remote.private,
        archived: remote.archived,
        canPush: true,
        status: "onboarded",
        onboardedAt: now,
        lastSeenAt: now,
      },
      update: {
        projectId: project.id,
        description: project.description,
        defaultBranch: link.defaultBranch,
        htmlUrl: link.htmlUrl,
        private: remote.private,
        archived: remote.archived,
        canPush: true,
        status: "onboarded",
        exclusionReason: null,
        excludedAt: null,
        onboardedAt: now,
        lastSeenAt: now,
      },
    });
    await finishExternalOperation(prepared.operationId, {
      status: "succeeded",
      result: { repository: fullName, repositoryId: link.id, created: remoteMutationReturned },
    });
    await recordMcpAudit({
      operationId: prepared.operationId,
      projectId: project.id,
      actor,
      toolName: PROJECT_REPOSITORY_PROVISION_ACTION,
      repository: fullName,
      outcome: "succeeded",
      durationMs: Date.now() - startedAt,
      metadata: { created: remoteMutationReturned, visibility: "private" },
    }).catch(() => undefined);
    return { status: "ready", created: remoteMutationReturned, repository: link };
  } catch (error) {
    const code = errorCode(error);
    await finishExternalOperation(prepared.operationId, {
      status: remoteMutationReturned ? "unknown" : "failed",
      errorCode: code,
    }).catch(() => undefined);
    await recordMcpAudit({
      operationId: prepared.operationId,
      projectId: project.id,
      actor,
      toolName: PROJECT_REPOSITORY_PROVISION_ACTION,
      repository: fullName,
      outcome: "failed",
      errorCode: code,
      durationMs: Date.now() - startedAt,
    }).catch(() => undefined);
    throw error;
  }
};

const linkRepositoryForExistingProject = async (projectId: string) => {
  const link = await prisma.giteaRepositoryLink.findFirst({
    where: { projectId },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    include: { project: { select: { slug: true, name: true } } },
  });
  if (!link) return undefined;
  return {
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
    ...(isRecord(link.capabilitiesJson) ? { capabilities: link.capabilitiesJson } : {}),
    ...(link.lastVerifiedAt ? { lastVerifiedAt: link.lastVerifiedAt.toISOString() } : {}),
    ...(link.lastSyncAt ? { lastSyncAt: link.lastSyncAt.toISOString() } : {}),
  } satisfies LinkedRepository;
};

export const retryPendingProjectRepositoryProvisioning = async (
  env: AppEnv,
  actor = "system:repository-provisioning",
  batchSize = 5,
) => {
  const operations = await prisma.externalOperation.findMany({
    where: { action: PROJECT_REPOSITORY_PROVISION_ACTION, status: { in: ["prepared", "executing", "failed", "unknown"] } },
    orderBy: { createdAt: "asc" },
    select: { projectId: true },
    take: 100,
  });
  const projectIds = [...new Set(operations.map((operation) => operation.projectId))];
  const results: Array<{ projectId: string; status: "ready" | "failed"; errorCode?: string }> = [];

  for (const projectId of projectIds) {
    if (results.length >= batchSize) break;
    const latest = await latestProvisioningOperation(projectId);
    if (!latest || !operationCanRetry(latest)) continue;
    const linked = await prisma.giteaRepositoryLink.count({ where: { projectId } });
    if (linked) continue;
    try {
      await provisionProjectRepository(env, projectId, actor);
      results.push({ projectId, status: "ready" });
    } catch (error) {
      results.push({ projectId, status: "failed", errorCode: errorCode(error) });
    }
  }
  return results;
};
