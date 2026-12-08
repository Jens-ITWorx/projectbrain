import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { assertSuccessfulActionRuns } from "../integrations/gitea/policy.js";
import { getGiteaClient } from "../integrations/gitea/service.js";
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

const normalizeWorkId = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^\p{ASCII}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .replace(/-+/g, "-")
    .slice(0, 120) || "work";

export const autonomyGiteaBranch = (itemId: string) =>
  `${GITEA_AUTO_BRANCH_PREFIX}${normalizeWorkId(itemId)}`;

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
  let state = await getAutonomyState(project.id);
  if (!state.enabled || !state.roadmap) {
    return { state, changed: false, reason: "auto_mode_inactive" as const };
  }
  if (state.status === "completed" || state.roadmap.status === "completed") {
    return { state, changed: false, reason: "auto_mode_completed" as const };
  }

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
  if (!link) return { state, changed: false, reason: "repository_not_linked" as const };
  if (link.accessMode !== "read_write") return { state, changed: false, reason: "primary_repository_read_only" as const };

  const client = getGiteaClient(env);
  const [pullRequests, branches] = await Promise.all([
    client.listPullRequests(link.owner, link.repository, "all"),
    client.listBranches(link.owner, link.repository),
  ]);
  const branchNames = new Set(branches.map((branch) => branch.name));
  let changed = false;
  let completedItems = 0;
  let activeItems = 0;

  for (const phase of state.roadmap.phases) {
    for (const item of phase.items) {
      if (item.waitingExternal || !isAutonomyItemInExecutionScope(item)) continue;
      const branch = autonomyGiteaBranch(item.id);
      const pullRequest = pullRequests
        .filter((entry) => entry.head.ref === branch && entry.base.ref === link.defaultBranch)
        .sort((left, right) => Date.parse(right.updated_at) - Date.parse(left.updated_at))[0];

      if (pullRequest?.merged && pullRequest.merge_commit_sha) {
        const runs = await client.listActionRuns(link.owner, link.repository, {
          headSha: pullRequest.head.sha,
          limit: 50,
        });
        try {
          const validatedRuns = assertSuccessfulActionRuns(runs.workflow_runs, branch, pullRequest.head.sha);
          const evidence = completionEvidence(
            branch,
            pullRequest.number,
            pullRequest.head.sha,
            pullRequest.merge_commit_sha,
            validatedRuns.map((run) => run.id),
          );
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
          if (!(error instanceof Error) || error.message !== "FEATURE_DELIVERY_CI_NOT_SUCCESSFUL") throw error;
          const summary = `Gitea PR #${pullRequest.number} is merged, but exact-head validation evidence is not green yet.`;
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

      if (pullRequest?.state === "open" || branchNames.has(branch)) {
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
