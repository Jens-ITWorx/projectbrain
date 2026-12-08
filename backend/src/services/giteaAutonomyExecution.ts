import { createHash } from "node:crypto";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { assertSuccessfulActionRuns } from "../integrations/gitea/policy.js";
import { getGiteaClient, getLinkedRepository, type LinkedRepository } from "../integrations/gitea/service.js";
import { GiteaApiError, type GiteaClient } from "../integrations/gitea/client.js";
import type { GiteaPullRequest } from "../integrations/gitea/types.js";
import { resolveDeliveryMergePolicy } from "../integrations/gitea/mergePolicy.js";
import { getFeatureDelivery } from "../repositories/featureDeliveryRepository.js";
import { hasAutonomyDeliveryCompletionEvidence, isProtectedSourceReviewEvidence } from "../repositories/autonomyCompletionEvidence.js";
import {
  appendAutonomyEvent,
  createAutonomyEvent,
  getAutonomyProject,
  getAutonomyState,
  hasGiteaAutonomyCompletionEvidence,
  saveAutonomyState,
  type AutonomyRoadmapItem,
  type AutonomyState,
  type AutonomyExecutionTarget,
} from "../repositories/autonomyRepository.js";
import { evaluateProjectCompletion } from "./projectCompletion.js";
import { isAutonomyItemInExecutionScope } from "./autonomyWork.js";

export const GITEA_AUTO_BRANCH_PREFIX = "projectbrain/auto/";
const GITEA_BRANCH_MAX_LENGTH = 100;
const GITEA_BRANCH_HASH_LENGTH = 20;
const GITEA_BRANCH_SLUG_MAX_LENGTH = GITEA_BRANCH_MAX_LENGTH - GITEA_AUTO_BRANCH_PREFIX.length;

const normalizeWorkId = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^\p{ASCII}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .replace(/-+/g, "-") || "work";

export const autonomyGiteaBranch = (itemId: string) => {
  const slug = normalizeWorkId(itemId);
  if (slug.length <= GITEA_BRANCH_SLUG_MAX_LENGTH) return `${GITEA_AUTO_BRANCH_PREFIX}${slug}`;

  const suffix = createHash("sha256").update(itemId, "utf8").digest("hex").slice(0, GITEA_BRANCH_HASH_LENGTH);
  const readableLength = GITEA_BRANCH_SLUG_MAX_LENGTH - GITEA_BRANCH_HASH_LENGTH - 1;
  const readable = slug.slice(0, readableLength).replace(/[._-]+$/g, "") || "work";
  return `${GITEA_AUTO_BRANCH_PREFIX}${readable}-${suffix}`;
};

export const isGiteaAutoExecutionBranch = (branch: string) =>
  branch.startsWith(GITEA_AUTO_BRANCH_PREFIX);

export const getGiteaAutonomyExecutionTarget = async (
  projectIdOrSlug: string,
  itemId: string,
): Promise<AutonomyExecutionTarget | undefined> => {
  const project = await getAutonomyProject(projectIdOrSlug);
  const link = await prisma.giteaRepositoryLink.findFirst({
    where: { projectId: project.id },
    orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      owner: true,
      repository: true,
      defaultBranch: true,
      accessMode: true,
    },
  });
  if (!link || link.accessMode !== "read_write") return undefined;
  return {
    surface: "gitea",
    claimMode: "branch",
    completionMode: "validated_merge",
    repositoryLinkId: link.id,
    owner: link.owner,
    repository: link.repository,
    fullName: `${link.owner}/${link.repository}`,
    defaultBranch: link.defaultBranch,
    branch: autonomyGiteaBranch(itemId),
  };
};

const getLinkedRepositoryById = async (projectId: string, repositoryLinkId: string): Promise<LinkedRepository | undefined> => {
  const link = await prisma.giteaRepositoryLink.findFirst({
    where: { id: repositoryLinkId, projectId },
    include: { project: { select: { slug: true, name: true } } },
  });
  if (!link || link.accessMode !== "read_write") return undefined;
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
  };
};

const completionEvidence = (
  branch: string,
  pullRequestNumber: number,
  headSha: string,
  mergeCommitSha: string,
  validationRunIds: number[],
) => [
  `gitea:auto:branch:${branch}`,
  `gitea:auto:pr:${pullRequestNumber}`,
  `gitea:auto:head:${headSha}`,
  `gitea:auto:merge:${mergeCommitSha}`,
  ...validationRunIds.map((runId) => `gitea:auto:validation:${runId}`),
];

/** Read genuine completion evidence; protected-source never contacts Actions. */
export const readAutonomyMergeEvidence = async (
  env: AppEnv, client: GiteaClient, link: LinkedRepository,
  item: Pick<AutonomyRoadmapItem, "id" | "deliveryId">, pullRequest: GiteaPullRequest,
): Promise<string[]> => {
  const delivery = item.deliveryId ? await getFeatureDelivery(link.projectId, item.deliveryId) : undefined;
  const branch = item.deliveryId ? delivery?.spec.branch : autonomyGiteaBranch(item.id);
  if (!branch || (item.deliveryId && (delivery?.spec.repositoryId !== link.id || delivery.spec.baseBranch !== link.defaultBranch))
      || !pullRequest.merged || pullRequest.base.ref !== link.defaultBranch || !pullRequest.merge_commit_sha) {
    throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
  }
  const policy = await resolveDeliveryMergePolicy(env, client, link);
  const canonicalHeadRef = pullRequest.head.ref === branch;
  const deletedBranchAlias = Boolean(item.deliveryId && delivery && policy.validationMode === "protected_source"
    && pullRequest.head.ref === `refs/pull/${pullRequest.number}/head`
    && pullRequest.head.label === branch
    && pullRequest.head.repo?.id === policy.repositoryId
    && pullRequest.base.repo?.id === policy.repositoryId);
  if (!canonicalHeadRef && !deletedBranchAlias) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
  if (deletedBranchAlias) {
    const receipt = delivery?.spec.sourceReviewEvidence;
    if (!delivery || !isProtectedSourceReviewEvidence(receipt)
        || !hasAutonomyDeliveryCompletionEvidence(delivery.spec)
        || delivery.spec.repositoryId !== link.id || delivery.spec.branch !== branch
        || delivery.spec.pullRequest?.number !== pullRequest.number
        || delivery.spec.headSha !== pullRequest.head.sha
        || delivery.spec.pullRequest.mergeCommitSha !== pullRequest.merge_commit_sha
        || !Number.isFinite(Date.parse(pullRequest.merged_at ?? ""))
        || Date.parse(pullRequest.merged_at ?? "") !== Date.parse(receipt.mergedAt)
        || receipt.repositoryId !== policy.repositoryId || receipt.policySha256 !== policy.policySha256
        || receipt.branch !== branch || receipt.defaultBranch !== link.defaultBranch
        || receipt.pullRequestNumber !== pullRequest.number || receipt.headSha !== pullRequest.head.sha
        || receipt.mergeCommitSha !== pullRequest.merge_commit_sha) {
      throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    }
    try {
      await client.getBranch(link.owner, link.repository, branch);
      throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    } catch (error) {
      if (!(error instanceof GiteaApiError) || error.status !== 404) throw error;
    }
  }
  if (policy.validationMode === "ci_v1") {
    const runs = await client.listActionRuns(link.owner, link.repository, { headSha: pullRequest.head.sha, limit: 50 });
    const validated = assertSuccessfulActionRuns(runs.workflow_runs, branch, pullRequest.head.sha);
    return completionEvidence(branch, pullRequest.number, pullRequest.head.sha, pullRequest.merge_commit_sha, validated.map((run) => run.id));
  }
  if (!item.deliveryId) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
  if (!delivery || !hasAutonomyDeliveryCompletionEvidence(delivery.spec)
      || delivery.spec.repositoryId !== link.id || delivery.spec.branch !== branch
      || delivery.spec.headSha !== pullRequest.head.sha
      || delivery.spec.pullRequest?.number !== pullRequest.number
      || delivery.spec.pullRequest.mergeCommitSha !== pullRequest.merge_commit_sha) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
  const receipt = delivery.spec.sourceReviewEvidence;
  if (receipt) {
    if (receipt.repositoryId !== policy.repositoryId || receipt.policySha256 !== policy.policySha256
        || receipt.branch !== branch || receipt.defaultBranch !== link.defaultBranch) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    return [...completionEvidence(branch, pullRequest.number, pullRequest.head.sha, pullRequest.merge_commit_sha, []),
      `gitea:auto:source-review:${receipt.policySha256}`,
      `gitea:auto:validation:protected_source:${receipt.policySha256}`];
  }
  // Previously verified Actions evidence remains historical evidence, never a
  // fresh status or a requirement to run Actions for this repository.
  const historical = delivery.spec.validationEvidence;
  if (!historical || !Number.isSafeInteger(historical.runId) || historical.runId < 1) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
  return completionEvidence(branch, pullRequest.number, pullRequest.head.sha, pullRequest.merge_commit_sha, [historical.runId]);
};

const appendUnique = (values: string[] | undefined, incoming: string[]) =>
  Array.from(new Set([...(values ?? []), ...incoming]));

const markLeaseReconciled = (state: AutonomyState, item: AutonomyRoadmapItem, summary: string) => {
  const lease = state.activeLease;
  if (!lease || lease.itemId !== item.id) return false;
  if (!state.completedLeases.some((entry) => entry.token === lease.token)) {
    state.completedLeases = [
      ...state.completedLeases,
      {
        token: lease.token,
        outcome: "success" as const,
        summary,
        addedTasks: [],
        completedAt: new Date().toISOString(),
      },
    ].slice(-50);
  }
  if (lease.runId) {
    const run = state.runs.find((entry) => entry.id === lease.runId);
    if (run) run.reportedWorkItems += 1;
    else state.runs = [...state.runs, { id: lease.runId, actor: lease.actor, startedAt: lease.createdAt, reportedWorkItems: 1 }].slice(-50);
  }
  delete state.activeLease;
  return true;
};

const advanceValidatedPhases = (state: AutonomyState) => {
  const roadmap = state.roadmap;
  if (!roadmap) return { changed: false, finalValidationReady: false };
  let changed = false;
  let finalValidationReady = false;

  while (roadmap.currentPhaseIndex < roadmap.phases.length) {
    const phase = roadmap.phases[roadmap.currentPhaseIndex];
    if (!phase) break;
    const scoped = phase.items.filter((item) => isAutonomyItemInExecutionScope(item));
    const complete = scoped.length > 0 && scoped.every((item) => item.status === "completed");
    if (!complete) break;

    if (roadmap.currentPhaseIndex < roadmap.phases.length - 1) {
      if (phase.status !== "completed") {
        phase.status = "completed";
        phase.brainstormConverged = true;
        phase.validationFailures = 0;
        changed = true;
      }
      roadmap.currentPhaseIndex += 1;
      const next = roadmap.phases[roadmap.currentPhaseIndex];
      if (next && next.status !== "completed" && next.status !== "active") {
        next.status = "active";
        changed = true;
      }
      continue;
    }

    finalValidationReady = true;
    if (phase.status !== "validating") {
      phase.status = "validating";
      phase.brainstormConverged = true;
      phase.validationFailures = 0;
      changed = true;
    }
    break;
  }

  return { changed, finalValidationReady };
};

const markProjectCompleteIfEligible = async (
  projectId: string,
  actor: string,
) => {
  const completion = await evaluateProjectCompletion(projectId, actor);
  if (completion.status !== "complete") return completion;

  let state = await getAutonomyState(projectId);
  const project = await getAutonomyProject(projectId);
  const roadmap = state.roadmap;
  if (!roadmap) return completion;
  const finalPhase = roadmap.phases[roadmap.phases.length - 1];
  const scoped = finalPhase?.items.filter((item) => isAutonomyItemInExecutionScope(item)) ?? [];
  if (!finalPhase || scoped.length === 0 || scoped.some((item) => item.status !== "completed")) return completion;

  finalPhase.status = "completed";
  roadmap.status = "completed";
  roadmap.completedAt = roadmap.completedAt ?? new Date().toISOString();
  state.status = "completed";
  state = appendAutonomyEvent(
    state,
    createAutonomyEvent(
      "autonomy.gitea.definition_of_done.reached",
      actor,
      "Gitea validated-merge evidence and downstream ProjectBrain state satisfy the configured Definition of Done.",
    ),
  );
  await saveAutonomyState(project, state, actor);
  return completion;
};

// State reads (UI polls every 10-20 s, MCP read tool) used to list pull
// requests, branches and action runs from Gitea on every call. Gitea webhooks,
// claims and reports already reconcile on every real change, so reads only
// reconcile when the last reconcile for that project is older than the TTL and
// concurrent readers share one in-flight reconcile.
const READ_RECONCILE_TTL_MS = 30_000;
const lastReconcileAt = new Map<string, number>();
const inFlightReadReconcile = new Map<string, Promise<AutonomyState>>();

export const resetAutonomyReadReconcileState = () => { lastReconcileAt.clear(); inFlightReadReconcile.clear(); };

export const readReconciledAutonomyState = async (env: AppEnv, projectIdOrSlug: string, actor: string): Promise<AutonomyState> => {
  const project = await getAutonomyProject(projectIdOrSlug);
  const last = lastReconcileAt.get(project.id) ?? 0;
  if (Date.now() - last < READ_RECONCILE_TTL_MS) return getAutonomyState(project.id);
  const running = inFlightReadReconcile.get(project.id);
  if (running) return running;
  const pending = reconcileGiteaAutonomyExecution(env, project.id, actor)
    .then((result) => result.state)
    .finally(() => inFlightReadReconcile.delete(project.id));
  inFlightReadReconcile.set(project.id, pending);
  return pending;
};

export const reconcileGiteaAutonomyExecution = async (
  env: AppEnv,
  projectIdOrSlug: string,
  actor = "system:gitea-auto-reconcile",
  retry = true,
): Promise<{
  state: AutonomyState;
  changed: boolean;
  reason: "auto_mode_inactive" | "auto_mode_completed" | "repository_not_linked" | "primary_repository_read_only" | "gitea_execution_reconciled" | "gitea_execution_current";
  repository?: string;
  completedItems?: number;
  activeItems?: number;
  completion?: Awaited<ReturnType<typeof markProjectCompleteIfEligible>>;
}> => {
  const project = await getAutonomyProject(projectIdOrSlug);
  lastReconcileAt.set(project.id, Date.now());
  let state = await getAutonomyState(project.id);
  if (!state.enabled || !state.roadmap) {
    return { state, changed: false, reason: "auto_mode_inactive" as const };
  }
  if (state.status === "completed" || state.roadmap.status === "completed") {
    return { state, changed: false, reason: "auto_mode_completed" as const };
  }

  const link = await getLinkedRepository(project.id);
  if (!link) return { state, changed: false, reason: "repository_not_linked" as const };
  if (link.accessMode !== "read_write") return { state, changed: false, reason: "primary_repository_read_only" as const };

  const client = getGiteaClient(env);
  type RepositorySnapshot = { pullRequests: GiteaPullRequest[]; branchNames: Set<string> };
  const snapshots = new Map<string, Promise<RepositorySnapshot>>();
  const snapshotFor = (repository: LinkedRepository): Promise<RepositorySnapshot> => {
    const existing = snapshots.get(repository.id);
    if (existing) return existing;
    const snapshot = Promise.all([
      client.listPullRequests(repository.owner, repository.repository, "all"),
      client.listBranches(repository.owner, repository.repository),
    ]).then(([pullRequestResult, branches]) => ({
      pullRequests: pullRequestResult,
      branchNames: new Set(branches.map((branch) => branch.name)),
    }));
    snapshots.set(repository.id, snapshot);
    return snapshot;
  };
  const primarySnapshot = await snapshotFor(link);
  let changed = false;
  let completedItems = 0;
  let activeItems = 0;

  for (const phase of state.roadmap.phases) {
    for (const item of phase.items) {
      if (item.waitingExternal || !isAutonomyItemInExecutionScope(item)) continue;
      let itemLink = link;
      let branch = autonomyGiteaBranch(item.id);
      let repositorySnapshot = primarySnapshot;
      let linkedDelivery: Awaited<ReturnType<typeof getFeatureDelivery>> | undefined;
      if (item.deliveryId) {
        try {
          linkedDelivery = await getFeatureDelivery(project.id, item.deliveryId);
        } catch (error) {
          if (!(error instanceof Error) || error.message !== "FEATURE_DELIVERY_NOT_FOUND") throw error;
          const summary = "The linked Gitea delivery no longer exists in this project; Auto work remains incomplete.";
          if (item.status === "pending") { item.status = "in_progress"; changed = true; }
          if (item.lastResult !== summary) { item.lastResult = summary; changed = true; }
          activeItems += 1;
          continue;
        }
        const repositoryLinkId = linkedDelivery.spec.repositoryId;
        if (typeof repositoryLinkId !== "string" || !repositoryLinkId || typeof linkedDelivery.spec.branch !== "string" || !linkedDelivery.spec.branch) {
          const summary = "The linked Gitea delivery has no verifiable repository and branch binding; Auto work remains incomplete.";
          if (item.status === "pending") { item.status = "in_progress"; changed = true; }
          if (item.lastResult !== summary) { item.lastResult = summary; changed = true; }
          activeItems += 1;
          continue;
        }
        const boundRepository = repositoryLinkId === link.id ? link : await getLinkedRepositoryById(project.id, repositoryLinkId);
        if (!boundRepository || typeof linkedDelivery.spec.baseBranch !== "string" || linkedDelivery.spec.baseBranch !== boundRepository.defaultBranch) {
          const summary = "The linked Gitea delivery target is no longer a verified writable project repository; Auto work remains incomplete.";
          if (item.status === "pending") { item.status = "in_progress"; changed = true; }
          if (item.lastResult !== summary) { item.lastResult = summary; changed = true; }
          activeItems += 1;
          continue;
        }
        itemLink = boundRepository;
        branch = linkedDelivery.spec.branch;
        repositorySnapshot = itemLink.id === link.id ? primarySnapshot : await snapshotFor(itemLink);
      }
      let pullRequest: GiteaPullRequest | undefined;
      if (linkedDelivery) {
        const pullRequestNumber = linkedDelivery.spec.pullRequest?.number;
        if (Number.isSafeInteger(pullRequestNumber) && (pullRequestNumber as number) > 0) {
          try {
            const exactPullRequest = await client.getPullRequest(itemLink.owner, itemLink.repository, pullRequestNumber as number);
            const deletedBranchAlias = exactPullRequest.merged === true
              && exactPullRequest.head.ref === `refs/pull/${pullRequestNumber}/head`;
            if (exactPullRequest.number === pullRequestNumber && (exactPullRequest.head.ref === branch || deletedBranchAlias)
                && exactPullRequest.base.ref === itemLink.defaultBranch) pullRequest = exactPullRequest;
          } catch (error) {
            if (!(error instanceof GiteaApiError) || error.status !== 404) throw error;
          }
        }
      } else {
        pullRequest = repositorySnapshot.pullRequests
          .filter((entry) => entry.head.ref === branch && entry.base.ref === itemLink.defaultBranch)
          .sort((left, right) => Date.parse(right.updated_at) - Date.parse(left.updated_at))[0];
      }

      if (pullRequest?.merged && pullRequest.merge_commit_sha) {
        try {
          const evidence = await readAutonomyMergeEvidence(env, client, itemLink, item, pullRequest);
          const summary = `Reconciled from Gitea PR #${pullRequest.number}: exact head ${pullRequest.head.sha.slice(0, 12)} validated and merged as ${pullRequest.merge_commit_sha.slice(0, 12)}.`;
          const previousEvidence = item.completionEvidence ?? [];
          if (item.status !== "completed" || !hasGiteaAutonomyCompletionEvidence(previousEvidence) || evidence.some((entry) => !previousEvidence.includes(entry))) {
            item.status = "completed";
            item.lastResult = summary;
            delete item.lastError;
            item.completionEvidence = appendUnique(previousEvidence, evidence);
            completedItems += 1;
            changed = true;
          }
          if (state.blocker?.itemId === item.id) {
            delete state.blocker;
            state.roadmap.status = "active";
            if (phase.status === "blocked") phase.status = "active";
            changed = true;
          }
          if (markLeaseReconciled(state, item, summary)) changed = true;
          continue;
        } catch (error) {
          if (!(error instanceof Error) || !["FEATURE_DELIVERY_CI_NOT_SUCCESSFUL", "FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED", "FEATURE_DELIVERY_NOT_FOUND"].includes(error.message)) throw error;
          const summary = `Gitea PR #${pullRequest.number} is merged, but qualified exact-head source completion evidence is not available yet.`;
          if (item.status === "pending") {
            item.status = "in_progress";
            changed = true;
          }
          if (item.lastResult !== summary) {
            item.lastResult = summary;
            changed = true;
          }
          activeItems += 1;
          continue;
        }
      }

      if (pullRequest?.state === "open" || repositorySnapshot.branchNames.has(branch)) {
        const summary = pullRequest?.state === "open"
          ? `Gitea PR #${pullRequest.number} is the active execution surface for this Auto work item.`
          : `Gitea branch '${branch}' atomically claims this Auto work item.`;
        if (item.status === "pending") {
          item.status = "in_progress";
          changed = true;
        }
        if (item.lastResult !== summary) {
          item.lastResult = summary;
          changed = true;
        }
        activeItems += 1;
      }
    }
  }

  const phaseProgress = advanceValidatedPhases(state);
  if (phaseProgress.changed) changed = true;
  if (changed && !state.blocker) state.status = "running";

  if (changed) {
    state = appendAutonomyEvent(
      state,
      createAutonomyEvent(
        "autonomy.gitea.reconciled",
        actor,
        `Reconciled Gitea execution evidence: ${completedItems} newly completed item(s), ${activeItems} active branch/PR item(s).`,
      ),
    );
    try {
      const freshProject = await getAutonomyProject(project.id);
      state = await saveAutonomyState(freshProject, state, actor);
    } catch (error) {
      if (retry && error instanceof Error && error.message === "AUTO_MODE_CONFLICT") {
        return reconcileGiteaAutonomyExecution(env, projectIdOrSlug, actor, false);
      }
      throw error;
    }
  }

  const finalPhase = state.roadmap?.phases.at(-1);
  const finalScoped = finalPhase?.items.filter((item) => isAutonomyItemInExecutionScope(item)) ?? [];
  const finalValidationReady = phaseProgress.finalValidationReady
    || Boolean(finalPhase && finalScoped.length > 0 && finalScoped.every((item) => item.status === "completed"));
  const completion = finalValidationReady
    ? await markProjectCompleteIfEligible(project.id, actor)
    : undefined;
  if (completion?.status === "complete") state = await getAutonomyState(project.id);

  return {
    state,
    changed,
    reason: changed ? "gitea_execution_reconciled" as const : "gitea_execution_current" as const,
    repository: `${link.owner}/${link.repository}`,
    completedItems,
    activeItems,
    completion,
  };
};
