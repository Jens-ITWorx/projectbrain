import { getFeatureDelivery } from "../repositories/featureDeliveryRepository.js";
import {
  appendAutonomyEvent,
  canResumeAutonomyLease,
  createAutonomyEvent,
  createAutonomyLease,
  evaluateAutonomyRunBudget,
  getAutonomyProject,
  saveAutonomyState,
  type AutonomyReportInput,
  type AutonomyRoadmapItem,
  type AutonomyState,
  type AutonomyWork,
} from "../repositories/autonomyRepository.js";
import { reconcileAutonomyPlan, type DeliveryRealitySignal } from "./autonomyReplanner.js";
import { reconcileRepositoryAutonomyRoadmap } from "./repositoryAutonomy.js";
import { chooseNextAutonomyWork } from "./autonomyScheduler.js";
import { hasOpenAutonomyExecutionItems, isAutonomyItemInExecutionScope, workPrompt } from "./autonomyWork.js";
import { getGiteaAutonomyExecutionTarget } from "./giteaAutonomyExecution.js";

const nowIso = () => new Date().toISOString();

const reconcileKnownDeliveryReality = async (state: AutonomyState, projectSlug: string) => {
  const items = state.roadmap?.phases.flatMap((phase) => phase.items).filter((item) => item.deliveryId && item.status !== "completed") ?? [];
  if (!items.length) return { state, changed: false, reasons: [] as string[] };
  const signals = (await Promise.all(items.map(async (item): Promise<DeliveryRealitySignal | undefined> => {
    try {
      const delivery = await getFeatureDelivery(projectSlug, item.deliveryId!);
      return {
        itemId: item.id, deliveryId: delivery.id, status: delivery.spec.status, headSha: delivery.spec.headSha,
        branch: delivery.spec.branch, baseBranch: delivery.spec.baseBranch,
        mergeCommitSha: delivery.spec.pullRequest?.mergeCommitSha, pullRequestNumber: delivery.spec.pullRequest?.number,
        mergedAt: delivery.spec.pullRequest?.mergedAt,
        ...(delivery.spec.validationEvidence ? { validationEvidence: delivery.spec.validationEvidence } : {}),
        ...(delivery.spec.sourceReviewEvidence ? { sourceReviewEvidence: delivery.spec.sourceReviewEvidence } : {}),
        ...(delivery.spec.status === "superseded" ? { supersededBy: delivery.spec.reviewFeedback ?? "replacement delivery" } : {}),
      };
    } catch (error) {
      const code = error instanceof Error ? error.message : "DELIVERY_READ_FAILED";
      if (code === "FEATURE_DELIVERY_NOT_FOUND") return { itemId: item.id, deliveryId: item.deliveryId!, status: "missing", branchMissing: true };
      return { itemId: item.id, deliveryId: item.deliveryId!, status: "unavailable", externalUnavailable: true };
    }
  }))).filter((signal): signal is DeliveryRealitySignal => Boolean(signal));
  return reconcileAutonomyPlan(state, signals);
};

/** Claim the next durable Auto Mode lease after reconciling external reality. */
export const claimAutonomyWork = async (projectIdOrSlug: string, actor = "chatgpt", runId?: string) => {
  const repositoryPlan = await reconcileRepositoryAutonomyRoadmap(projectIdOrSlug, actor);
  const project = await getAutonomyProject(projectIdOrSlug);
  let state = repositoryPlan.state;
  const reality = await reconcileKnownDeliveryReality(state, project.slug);
  if (reality.changed) {
    state = appendAutonomyEvent(reality.state, createAutonomyEvent("autonomy.plan.reconciled", "system", reality.reasons.join(" ")));
    state = await saveAutonomyState(project, state, "system");
  } else state = reality.state;
  if (!state.enabled) throw new Error("AUTO_MODE_DISABLED");
  if (!state.roadmap) throw new Error("AUTO_MODE_ROADMAP_REQUIRED");
  if (state.status === "blocked" || state.roadmap.status === "blocked") return { state, work: undefined };
  if (state.status === "completed" || state.roadmap.status === "completed") return { state, work: undefined };
  if (state.activeLease) {
    if (!canResumeAutonomyLease(state.activeLease, actor, runId)) return { state, work: undefined, resumed: false, busy: true };
    const phase = state.roadmap.phases.find((entry) => entry.id === state.activeLease!.phaseId)!;
    const item = state.activeLease.itemId ? phase?.items.find((entry) => entry.id === state.activeLease!.itemId) : undefined;
    const execution = item && state.activeLease.kind === "implement"
      ? await getGiteaAutonomyExecutionTarget(project.id, item.id)
      : undefined;
    const work: AutonomyWork = { token: state.activeLease.token, kind: state.activeLease.kind, projectId: project.slug, roadmapId: state.roadmap.id, roadmapTitle: state.roadmap.title, phaseId: phase.id, phaseTitle: phase.title, phaseObjective: phase.objective, ...(item ? { itemId: item.id, itemTitle: item.title, deliveryId: item.deliveryId } : {}), ...(execution ? { execution } : {}), prompt: workPrompt(state.activeLease.kind, phase, item), expiresAt: state.activeLease.expiresAt };
    return { state, work, resumed: true };
  }

  if (runId) {
    const budget = evaluateAutonomyRunBudget(state, actor, runId);
    if (!budget.allowed) {
      if (budget.reason === "owner_mismatch") return { state, work: undefined, resumed: false, busy: true };
      return { state, work: undefined, budgetReached: true, budgetReason: budget.reason };
    }
    if (!state.runs.some((entry) => entry.id === runId)) state.runs = [...state.runs, budget.run].slice(-50);
  }

  const roadmap = state.roadmap;
  if (state.pauseAfterCurrent) {
    state.pauseAfterCurrent = false;
    state.enabled = false;
    state.status = "off";
    state = appendAutonomyEvent(state, createAutonomyEvent("autonomy.paused_after_current", actor, "Auto Mode paused after the current work item completed."));
    state = await saveAutonomyState(project, state, actor);
    return { state, work: undefined, pausedAfterCurrent: true };
  }
  const executionItems = roadmap.phases.flatMap((entry) => entry.items).filter((item) => isAutonomyItemInExecutionScope(item));
  if (executionItems.every((item) => item.status === "completed")) {
    const { evaluateProjectCompletion } = await import("./projectCompletion.js");
    const completion = await evaluateProjectCompletion(project.id, actor);
    if (completion.status === "complete") {
      roadmap.status = "completed";
      roadmap.completedAt = roadmap.completedAt ?? nowIso();
      state.status = "completed";
      state = appendAutonomyEvent(state, createAutonomyEvent("autonomy.definition_of_done.reached", actor, completion.summary));
      state = await saveAutonomyState(project, state, actor);
      return { state, work: undefined, completedByDefinitionOfDone: true };
    }
  }

  let phase = roadmap.phases[roadmap.currentPhaseIndex];
  while (phase?.status === "completed" && roadmap.currentPhaseIndex < roadmap.phases.length - 1) {
    roadmap.currentPhaseIndex += 1;
    phase = roadmap.phases[roadmap.currentPhaseIndex];
    phase.status = "active";
  }
  if (!phase || roadmap.phases.every((entry) => entry.status === "completed")) {
    roadmap.status = "completed";
    roadmap.completedAt = nowIso();
    state.status = "completed";
    state = appendAutonomyEvent(state, createAutonomyEvent("autonomy.roadmap.completed", actor, `Roadmap '${roadmap.title}' completed.`));
    state = await saveAutonomyState(project, state, actor);
    return { state, work: undefined };
  }

  let kind: "brainstorm" | "implement" | "validate_phase";
  let item: AutonomyRoadmapItem | undefined;
  const unfinishedItem = phase.items.find((entry) => entry.status === "in_progress");
  if (unfinishedItem) unfinishedItem.status = "pending";
  const scheduled = chooseNextAutonomyWork(roadmap.phases, roadmap.currentPhaseIndex, state.schedulingPolicy);
  if (scheduled?.phase) {
    phase = scheduled.phase;
    roadmap.currentPhaseIndex = scheduled.phaseIndex;
  }
  const nextItem = scheduled?.item;
  if (!nextItem && hasOpenAutonomyExecutionItems(phase)) return { state, work: undefined, busy: true };
  const initialBrainstormNeeded = state.autoBrainstorm && phase.items.length === 0 && phase.brainstormIterations === 0 && !phase.brainstormConverged;
  if (nextItem) {
    kind = "implement";
    item = nextItem;
    item.status = "in_progress";
    item.attempts += 1;
    phase.status = "executing";
  } else if (initialBrainstormNeeded || (state.autoBrainstorm && !phase.brainstormConverged && phase.brainstormIterations < state.maxBrainstormIterations)) {
    kind = "brainstorm";
    phase.status = "brainstorming";
  } else {
    phase.brainstormConverged = true;
    kind = "validate_phase";
    phase.status = "validating";
  }
  const lease = createAutonomyLease(state, actor, kind, phase, item, runId);
  state.activeLease = lease;
  state.status = "running";
  state = appendAutonomyEvent(state, createAutonomyEvent("autonomy.work.claimed", actor, `Claimed ${kind} work for '${item?.title ?? phase.title}'.`));
  state = await saveAutonomyState(project, state, actor);
  const execution = item && kind === "implement"
    ? await getGiteaAutonomyExecutionTarget(project.id, item.id)
    : undefined;
  const work: AutonomyWork = { token: lease.token, kind, projectId: project.slug, roadmapId: roadmap.id, roadmapTitle: roadmap.title, phaseId: phase.id, phaseTitle: phase.title, phaseObjective: phase.objective, ...(item ? { itemId: item.id, itemTitle: item.title, deliveryId: item.deliveryId } : {}), ...(execution ? { execution } : {}), prompt: workPrompt(kind, phase, item), expiresAt: lease.expiresAt };
  return { state, work, resumed: false };
};
