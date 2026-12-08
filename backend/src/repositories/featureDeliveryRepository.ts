import {
  ApprovalState,
  DeliveryChangeOperation,
  DeliveryStatus,
  DeliveryValidationStatus,
  type Prisma,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../db/prisma.js";
import { isProtectedSourceReviewEvidence, type ProtectedSourceReviewEvidence } from "./autonomyCompletionEvidence.js";
import { createInitiativeForProject } from "./initiativesRepository.js";

export type FeatureDeliveryStatus =
  | "draft" | "awaiting_approval" | "approved" | "executing" | "validating"
  | "pull_request_open" | "merged" | "verified" | "released" | "blocked"
  | "failed" | "cancelled" | "superseded";
export type FeatureDeliveryRiskLevel = "low" | "medium" | "high" | "destructive";
export type FeatureValidationResult = { command: string; status: "passed" | "failed" | "not_run"; summary?: string; headSha?: string; scope?: "current" | "historical" | "unbound"; provider?: string | null };
export type FeatureValidationEvidence = {
  provider: "gitea_actions"; runId: number; runNumber: number; url: string; workflowPath: string;
  headSha: string; conclusion: "success"; verifiedAt: string;
};
export type FeatureDeliverySpec = {
  version: number; problem: string; desiredOutcome: string; users: string[]; goals: string[]; nonGoals: string[];
  acceptanceCriteria: string[]; implementationPlan: string[]; risks: string[]; validationCommands: string[];
  status: FeatureDeliveryStatus; branch?: string; baseBranch?: string; repositoryId?: string; changedFiles: string[]; progressNotes: string[];
  reviewFeedback?: string;
  headSha?: string; validationResults: FeatureValidationResult[]; currentValidationResults?: FeatureValidationResult[]; validationEvidence?: FeatureValidationEvidence;
  sourceReviewEvidence?: ProtectedSourceReviewEvidence;
  pullRequest?: { number: number; url: string; title: string; state: string; mergedAt?: string; mergeCommitSha?: string };
  updatedBy: string; updatedAt: string;
};
export type FeatureDeliveryDto = {
  id: string; projectId: string; title: string; intent: string; priority: "critical" | "important" | "normal" | "low";
  approvalState: string; spec: FeatureDeliverySpec; createdAt: string; updatedAt: string;
};
export type FeatureDeliveryInput = {
  title: string; intent: string; priority?: FeatureDeliveryDto["priority"]; problem: string; desiredOutcome: string;
  users?: string[]; goals: string[]; nonGoals?: string[]; acceptanceCriteria: string[]; implementationPlan: string[];
  risks?: string[]; validationCommands: string[]; riskLevel?: FeatureDeliveryRiskLevel;
};
export type DeliveryChangeInput = {
  path: string; operation: "create" | "update" | "delete" | "rename"; previousPath?: string;
  beforeSha?: string; afterSha?: string; commitSha?: string;
};

const deliveryTransitions: Record<FeatureDeliveryStatus, readonly FeatureDeliveryStatus[]> = {
  draft: ["awaiting_approval", "approved", "cancelled"],
  awaiting_approval: ["awaiting_approval", "approved", "cancelled"],
  approved: ["approved", "executing", "awaiting_approval", "cancelled"],
  executing: ["executing", "validating", "blocked", "failed", "cancelled"],
  validating: ["validating", "pull_request_open", "blocked", "failed", "cancelled"],
  pull_request_open: ["pull_request_open", "merged", "failed", "blocked", "cancelled"],
  merged: ["merged", "verified", "superseded"],
  verified: ["verified", "released", "superseded"],
  released: ["released", "superseded"],
  blocked: ["blocked", "approved", "cancelled"],
  failed: ["failed", "approved", "cancelled"],
  cancelled: ["cancelled"],
  superseded: ["superseded"],
};

export const canTransitionFeatureDeliveryStatus = (from: FeatureDeliveryStatus, to: FeatureDeliveryStatus) => deliveryTransitions[from]?.includes(to) ?? false;
export const assertFeatureDeliveryTransition = (from: FeatureDeliveryStatus, to: FeatureDeliveryStatus) => {
  if (!canTransitionFeatureDeliveryStatus(from, to)) throw new Error("FEATURE_DELIVERY_INVALID_TRANSITION");
};

const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const publicId = (value: { id: string; slug?: string | null }) => value.slug ?? value.id;
const toPriority = (value: string): FeatureDeliveryDto["priority"] =>
  (["critical", "important", "normal", "low"].includes(value) ? value : "normal") as FeatureDeliveryDto["priority"];
const validationStatus = (status: DeliveryValidationStatus): FeatureValidationResult["status"] =>
  status === DeliveryValidationStatus.passed ? "passed" : status === DeliveryValidationStatus.failed ? "failed" : "not_run";
export const actionValidationCommand = (workflowPath: string) => `Gitea Actions: ${workflowPath}`;
export const reportedValidationResult = (entry: { command: string; status: DeliveryValidationStatus; provider: string | null; summary: string | null }): FeatureValidationResult => {
  // Old syncs copied one workflow result onto every planned command, including
  // native PR and live-provider checks that the workflow had never executed.
  const inferredLegacyResult = entry.provider === "gitea_actions" && entry.status === DeliveryValidationStatus.passed && entry.command !== actionValidationCommand(entry.summary ?? "");
  return { command: entry.command, status: inferredLegacyResult ? "not_run" : validationStatus(entry.status),
    ...(inferredLegacyResult ? { summary: `Legacy inferred result; verify this check independently. Observed workflow: ${entry.summary ?? "unknown"}` } : entry.summary ? { summary: entry.summary } : {}) };
};
const hasStatus = (status: DeliveryStatus, allowed: DeliveryStatus[]) => allowed.includes(status);
const normalizedRiskLevel = (value: FeatureDeliveryRiskLevel | undefined): FeatureDeliveryRiskLevel => value ?? "medium";
const requiresHumanDecision = (riskLevel: FeatureDeliveryRiskLevel) => riskLevel === "high" || riskLevel === "destructive";
const authorizationMode = (riskLevel: FeatureDeliveryRiskLevel) => riskLevel === "low" ? "auto_allowed" : "auto_allowed_with_audit";

const getProject = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  return project;
};
const planInclude = {
  initiative: true,
  runs: { orderBy: { createdAt: "desc" as const }, include: {
    repositoryLink: true,
    changes: { orderBy: { createdAt: "asc" as const } },
    validations: { orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }], take: 200 },
  } },
} satisfies Prisma.DeliveryPlanInclude;
const sourceReviewCommand = "Protected source native review";
type PlanWithRuntime = Prisma.DeliveryPlanGetPayload<{ include: typeof planInclude }>;

const toDto = (projectSlug: string, plan: PlanWithRuntime): FeatureDeliveryDto => {
  const run = plan.runs[0];
  const selected = new Map<string, string>();
  const validationRows = (run?.validations ?? []).filter((entry) => entry.provider !== "protected_source");
  const validationResults = validationRows.map((entry) => {
    const key = JSON.stringify([entry.provider, entry.command]);
    const bound = Boolean(run?.headSha && entry.headSha === run.headSha);
    const current = bound && !selected.has(key);
    if (current) selected.set(key, entry.id);
    return { ...reportedValidationResult(entry), provider: entry.provider, ...(entry.headSha ? { headSha: entry.headSha } : {}),
      scope: (!entry.headSha ? "unbound" : current ? "current" : "historical") as "current" | "historical" | "unbound" };
  });
  const actionValidation = run?.validations.find((entry) => entry.provider === "gitea_actions" && entry.status === DeliveryValidationStatus.passed && entry.verifiedAt && run.headSha && entry.headSha === run.headSha);
  const validationEvidence = actionValidation?.externalRunId && actionValidation.externalUrl && actionValidation.headSha && actionValidation.verifiedAt
    ? { provider: "gitea_actions" as const, runId: Number(actionValidation.externalRunId), runNumber: Number(actionValidation.checkName?.replace(/^run-/, "") ?? actionValidation.externalRunId), url: actionValidation.externalUrl, workflowPath: actionValidation.summary ?? "gitea-actions", headSha: actionValidation.headSha, conclusion: "success" as const, verifiedAt: actionValidation.verifiedAt.toISOString() }
    : undefined;
  const sourceReviewRow = run?.validations.find((entry) => entry.command === sourceReviewCommand
    && entry.provider === "protected_source" && entry.status === DeliveryValidationStatus.passed
    && entry.headSha && entry.headSha === run.headSha && entry.verifiedAt);
  let sourceReviewEvidence: ProtectedSourceReviewEvidence | undefined;
  if (sourceReviewRow?.summary && run?.pullRequestNumber && run.mergeCommitSha && run.mergedAt
      && new Set<string>([DeliveryStatus.merged, DeliveryStatus.verified, DeliveryStatus.released]).has(run.status)) {
    try {
      const parsed: unknown = JSON.parse(sourceReviewRow.summary);
      if (isProtectedSourceReviewEvidence(parsed)
          && parsed.headSha === run.headSha
          && parsed.branch === run.branch
          && parsed.defaultBranch === run.baseBranch
          && parsed.pullRequestNumber === run.pullRequestNumber
          && parsed.mergeCommitSha === run.mergeCommitSha
          && parsed.mergedAt === run.mergedAt.toISOString()
          && parsed.verifiedAt === sourceReviewRow.verifiedAt!.toISOString()) sourceReviewEvidence = parsed;
    } catch { /* malformed persisted receipts remain unavailable as proof */ }
  }
  const pullRequest = run?.pullRequestNumber && run.pullRequestUrl && run.pullRequestTitle
    ? { number: run.pullRequestNumber, url: run.pullRequestUrl, title: run.pullRequestTitle, state: run.pullRequestState ?? "open", ...(run.mergedAt ? { mergedAt: run.mergedAt.toISOString() } : {}), ...(run.mergeCommitSha ? { mergeCommitSha: run.mergeCommitSha } : {}) }
    : undefined;
  return {
    id: publicId(plan), projectId: projectSlug, title: plan.title, intent: plan.intent, priority: toPriority(plan.priority), approvalState: plan.approvalState,
    spec: {
      version: plan.version, problem: plan.problem, desiredOutcome: plan.desiredOutcome, users: strings(plan.usersJson), goals: strings(plan.goalsJson),
      nonGoals: strings(plan.nonGoalsJson), acceptanceCriteria: strings(plan.acceptanceCriteriaJson), implementationPlan: strings(plan.implementationPlanJson),
      risks: strings(plan.risksJson), validationCommands: strings(plan.validationCommandsJson), status: plan.status, branch: run?.branch, baseBranch: run?.baseBranch,
      repositoryId: run?.repositoryLinkId, changedFiles: Array.from(new Set(run?.changes.map((change) => change.path) ?? [])),
      progressNotes: run?.changes.map((change) => `${change.operation}: ${change.previousPath ? `${change.previousPath} -> ` : ""}${change.path}`) ?? [],
      ...(run?.headSha ? { headSha: run.headSha } : {}), validationResults,
      currentValidationResults: validationResults.filter((entry) => entry.scope === "current"),
      ...(plan.reviewFeedback ? { reviewFeedback: plan.reviewFeedback } : {}),
      validationEvidence, sourceReviewEvidence, pullRequest, updatedBy: plan.updatedBy ?? plan.createdBy, updatedAt: plan.updatedAt.toISOString(),
    },
    createdAt: plan.createdAt.toISOString(), updatedAt: plan.updatedAt.toISOString(),
  };
};
const getDeliveryRow = async (projectIdOrSlug: string, deliveryId: string) => {
  const project = await getProject(projectIdOrSlug);
  const plan = await prisma.deliveryPlan.findFirst({ where: { projectId: project.id, OR: [{ id: deliveryId }, { slug: deliveryId }] }, include: planInclude });
  if (!plan) throw new Error("FEATURE_DELIVERY_NOT_FOUND");
  return { project, plan };
};
const emit = async (tx: Prisma.TransactionClient, projectId: string, aggregateId: string, eventType: string, payload: unknown) => {
  await tx.outboxEvent.create({ data: { eventId: randomUUID(), projectId, aggregateType: "delivery", aggregateId, eventType, payloadJson: toJson(payload) } });
};

export const assertFeatureDeliveryPlanComplete = (spec: Pick<FeatureDeliverySpec, "problem" | "desiredOutcome" | "goals" | "acceptanceCriteria" | "implementationPlan" | "validationCommands">) => {
  if (!spec.problem.trim() || !spec.desiredOutcome.trim() || !spec.goals.length || !spec.acceptanceCriteria.length || !spec.implementationPlan.length || !spec.validationCommands.length) throw new Error("FEATURE_DELIVERY_PLAN_INCOMPLETE");
};
export const assertFeatureDeliveryActionEvidence = (evidence: FeatureValidationEvidence | undefined, headSha: string) => {
  if (!evidence || evidence.provider !== "gitea_actions" || evidence.conclusion !== "success" || evidence.headSha !== headSha) throw new Error("FEATURE_DELIVERY_CI_EVIDENCE_REQUIRED");
};
export const canSyncFeatureDeliveryValidation = (status: FeatureDeliveryStatus): boolean =>
  ["executing", "validating", "pull_request_open"].includes(status);
export const statusAfterFeatureDeliveryValidationSync = (status: FeatureDeliveryStatus): "validating" | "pull_request_open" =>
  status === "pull_request_open" ? "pull_request_open" : "validating";

export const createFeatureDelivery = async (projectIdOrSlug: string, input: FeatureDeliveryInput, actor = "chatgpt") => {
  assertFeatureDeliveryPlanComplete({ problem: input.problem, desiredOutcome: input.desiredOutcome, goals: input.goals, acceptanceCriteria: input.acceptanceCriteria, implementationPlan: input.implementationPlan, validationCommands: input.validationCommands });
  const riskLevel = normalizedRiskLevel(input.riskLevel);
  const humanDecisionRequired = requiresHumanDecision(riskLevel);
  const initiative = await createInitiativeForProject(projectIdOrSlug, { title: input.title, intent: input.intent, priority: input.priority, sourceType: "chatgpt_feature_delivery" });
  const project = await getProject(projectIdOrSlug);
  const initiativeRow = await prisma.initiative.findFirstOrThrow({ where: { projectId: project.id, OR: [{ id: initiative.id }, { slug: initiative.id }] } });
  const now = new Date();
  const plan = await prisma.$transaction(async (tx) => {
    const created = await tx.deliveryPlan.create({ data: {
      projectId: project.id, initiativeId: initiativeRow.id, slug: publicId(initiativeRow), title: input.title, intent: input.intent, priority: input.priority ?? "normal",
      problem: input.problem, desiredOutcome: input.desiredOutcome, usersJson: toJson(input.users ?? []), goalsJson: toJson(input.goals), nonGoalsJson: toJson(input.nonGoals ?? []),
      acceptanceCriteriaJson: toJson(input.acceptanceCriteria), implementationPlanJson: toJson(input.implementationPlan), risksJson: toJson(input.risks ?? []), validationCommandsJson: toJson(input.validationCommands),
      status: humanDecisionRequired ? DeliveryStatus.awaiting_approval : DeliveryStatus.approved,
      approvalState: humanDecisionRequired ? ApprovalState.pending : ApprovalState.approved,
      approvedAt: humanDecisionRequired ? null : now,
      approvedBy: humanDecisionRequired ? null : actor,
      createdBy: actor, updatedBy: actor,
    }, include: planInclude });
    await tx.initiative.update({ where: { id: initiativeRow.id }, data: {
      status: humanDecisionRequired ? "proposed" : "planned",
      approvalState: humanDecisionRequired ? ApprovalState.pending : ApprovalState.approved,
      updatedBy: actor,
    } });
    await emit(
      tx,
      project.id,
      created.id,
      humanDecisionRequired ? "delivery.plan.user_decision_required" : "delivery.plan.auto_authorized",
      humanDecisionRequired
        ? { actor, slug: created.slug, riskLevel, policyDecision: "USER_DECISION_REQUIRED" }
        : { actor, slug: created.slug, riskLevel, policyDecision: riskLevel === "low" ? "AUTO_ALLOWED" : "AUTO_ALLOWED_WITH_AUDIT", mode: authorizationMode(riskLevel) },
    );
    return created;
  });
  return toDto(project.slug, plan);
};
export const listFeatureDeliveries = async (projectIdOrSlug: string) => {
  const project = await getProject(projectIdOrSlug);
  const plans = await prisma.deliveryPlan.findMany({ where: { projectId: project.id }, orderBy: { updatedAt: "desc" }, include: planInclude });
  return plans.map((plan) => toDto(project.slug, plan));
};
export const getFeatureDelivery = async (projectIdOrSlug: string, deliveryId: string) => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  return toDto(project.slug, plan);
};
export const updateFeatureDelivery = async (projectIdOrSlug: string, deliveryId: string, patch: Partial<FeatureDeliveryInput>, actor = "chatgpt") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  if (!hasStatus(plan.status, [DeliveryStatus.draft, DeliveryStatus.awaiting_approval, DeliveryStatus.approved])) throw new Error("FEATURE_DELIVERY_PLAN_LOCKED");
  if (plan.approvalState === ApprovalState.blocked) throw new Error("FEATURE_DELIVERY_BLOCKED");
  const riskLevel = normalizedRiskLevel(patch.riskLevel ?? (plan.approvalState === ApprovalState.pending ? "high" : "medium"));
  const humanDecisionRequired = requiresHumanDecision(riskLevel);
  assertFeatureDeliveryTransition(plan.status, humanDecisionRequired ? DeliveryStatus.awaiting_approval : DeliveryStatus.approved);
  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: {
      title: patch.title, intent: patch.intent, priority: patch.priority, problem: patch.problem, desiredOutcome: patch.desiredOutcome,
      usersJson: patch.users ? toJson(patch.users) : undefined, goalsJson: patch.goals ? toJson(patch.goals) : undefined, nonGoalsJson: patch.nonGoals ? toJson(patch.nonGoals) : undefined,
      acceptanceCriteriaJson: patch.acceptanceCriteria ? toJson(patch.acceptanceCriteria) : undefined, implementationPlanJson: patch.implementationPlan ? toJson(patch.implementationPlan) : undefined,
      risksJson: patch.risks ? toJson(patch.risks) : undefined, validationCommandsJson: patch.validationCommands ? toJson(patch.validationCommands) : undefined,
      status: humanDecisionRequired ? DeliveryStatus.awaiting_approval : DeliveryStatus.approved,
      approvalState: humanDecisionRequired ? ApprovalState.pending : ApprovalState.approved,
      approvedAt: humanDecisionRequired ? null : now,
      approvedBy: humanDecisionRequired ? null : actor,
      reviewFeedback: null, version: { increment: 1 }, updatedBy: actor,
    }, include: planInclude });
    if (plan.initiativeId) await tx.initiative.update({ where: { id: plan.initiativeId }, data: {
      status: humanDecisionRequired ? "proposed" : "planned",
      approvalState: humanDecisionRequired ? ApprovalState.pending : ApprovalState.approved,
      updatedBy: actor,
    } });
    await emit(
      tx,
      project.id,
      plan.id,
      humanDecisionRequired ? "delivery.plan.user_decision_required" : "delivery.plan.auto_authorized",
      humanDecisionRequired
        ? { actor, version: row.version, riskLevel, policyDecision: "USER_DECISION_REQUIRED" }
        : { actor, version: row.version, riskLevel, policyDecision: riskLevel === "low" ? "AUTO_ALLOWED" : "AUTO_ALLOWED_WITH_AUDIT", mode: authorizationMode(riskLevel) },
    );
    return row;
  });
  return toDto(project.slug, updated);
};
export const approveFeatureDelivery = async (projectIdOrSlug: string, deliveryId: string, actor = "owner") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  assertFeatureDeliveryPlanComplete({ problem: plan.problem, desiredOutcome: plan.desiredOutcome, goals: strings(plan.goalsJson), acceptanceCriteria: strings(plan.acceptanceCriteriaJson), implementationPlan: strings(plan.implementationPlanJson), validationCommands: strings(plan.validationCommandsJson) });
  if (!hasStatus(plan.status, [DeliveryStatus.draft, DeliveryStatus.awaiting_approval, DeliveryStatus.approved])) throw new Error("FEATURE_DELIVERY_APPROVAL_LOCKED");
  assertFeatureDeliveryTransition(plan.status, DeliveryStatus.approved);
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: DeliveryStatus.approved, approvalState: ApprovalState.approved, approvedAt: new Date(), approvedBy: actor, reviewFeedback: null, updatedBy: actor }, include: planInclude });
    if (plan.initiativeId) await tx.initiative.update({ where: { id: plan.initiativeId }, data: { status: "planned", approvalState: ApprovalState.approved, updatedBy: actor } });
    await emit(tx, project.id, plan.id, "delivery.plan.approved", { actor, version: row.version });
    return row;
  });
  return toDto(project.slug, updated);
};

export const rejectFeatureDelivery = async (projectIdOrSlug: string, deliveryId: string, actor = "owner", reason?: string) => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  if (!hasStatus(plan.status, [DeliveryStatus.draft, DeliveryStatus.awaiting_approval])) throw new Error("FEATURE_DELIVERY_REJECTION_LOCKED");
  assertFeatureDeliveryTransition(plan.status, DeliveryStatus.awaiting_approval);
  return prisma.$transaction(async (tx) => {
    const feedback = reason?.trim() || "Herwerk dit plan voor een nieuwe uitvoeringspoging.";
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: DeliveryStatus.awaiting_approval, approvalState: ApprovalState.rejected, reviewFeedback: feedback, updatedBy: actor }, include: planInclude });
    if (plan.initiativeId) await tx.initiative.update({ where: { id: plan.initiativeId }, data: { approvalState: ApprovalState.rejected, updatedBy: actor } });
    await emit(tx, project.id, plan.id, "delivery.plan.revision_requested", { actor, version: row.version, reason: feedback });
    return toDto(project.slug, row);
  });
};
export const startFeatureDelivery = async (projectIdOrSlug: string, deliveryId: string, branch: string, actor = "chatgpt", input: { repositoryLinkId?: string; baseCommitSha?: string; headSha?: string } = {}) => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  assertFeatureDeliveryPlanComplete({ problem: plan.problem, desiredOutcome: plan.desiredOutcome, goals: strings(plan.goalsJson), acceptanceCriteria: strings(plan.acceptanceCriteriaJson), implementationPlan: strings(plan.implementationPlanJson), validationCommands: strings(plan.validationCommandsJson) });
  if (plan.approvalState !== ApprovalState.approved || plan.status !== DeliveryStatus.approved) throw new Error("FEATURE_DELIVERY_APPROVAL_REQUIRED");
  assertFeatureDeliveryTransition(plan.status, DeliveryStatus.executing);
  const repository = input.repositoryLinkId
    ? await prisma.giteaRepositoryLink.findFirst({ where: { id: input.repositoryLinkId, projectId: project.id } })
    : await prisma.giteaRepositoryLink.findFirst({ where: { projectId: project.id }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
  if (!repository) throw new Error("GITEA_LINK_NOT_FOUND");
  const updated = await prisma.$transaction(async (tx) => {
    const run = await tx.deliveryRun.create({ data: { deliveryPlanId: plan.id, repositoryLinkId: repository.id, branch, baseBranch: repository.defaultBranch, baseCommitSha: input.baseCommitSha, headSha: input.headSha, status: DeliveryStatus.executing, createdBy: actor, updatedBy: actor } });
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: DeliveryStatus.executing, approvalState: ApprovalState.approved, approvedAt: plan.approvedAt ?? new Date(), approvedBy: plan.approvedBy ?? actor, updatedBy: actor }, include: planInclude });
    const investigation = await tx.findingInvestigation.findUnique({ where: { deliveryPlanId: plan.id } });
    if (investigation) {
      await tx.findingInvestigation.update({ where: { id: investigation.id }, data: { status: "fixing" } });
      await tx.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: "fixing" } });
    }
    if (plan.initiativeId) await tx.initiative.update({ where: { id: plan.initiativeId }, data: { status: "active", approvalState: ApprovalState.approved, updatedBy: actor } });
    await emit(tx, project.id, plan.id, "delivery.run.started", { actor, runId: run.id, repositoryLinkId: repository.id, branch, authorization: "projectbrain_policy" });
    return row;
  });
  return toDto(project.slug, updated);
};
export const recordFeatureDeliveryProgress = async (projectIdOrSlug: string, deliveryId: string, input: { changedFiles?: string[]; changes?: DeliveryChangeInput[]; note?: string; validationResults?: FeatureValidationResult[]; readyForReview?: boolean; headSha?: string }, actor = "chatgpt") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  const run = plan.runs[0];
  if (!run || plan.approvalState !== ApprovalState.approved || !hasStatus(plan.status, [DeliveryStatus.executing, DeliveryStatus.validating, DeliveryStatus.pull_request_open])) throw new Error("FEATURE_DELIVERY_PROGRESS_FORBIDDEN");
  const changes: DeliveryChangeInput[] = input.changes ?? (input.changedFiles ?? []).map((path) => ({ path, operation: "update" }));
  const updated = await prisma.$transaction(async (tx) => {
    for (const change of changes) await tx.deliveryFileChange.create({ data: { deliveryRunId: run.id, path: change.path, previousPath: change.previousPath, operation: change.operation as DeliveryChangeOperation, beforeSha: change.beforeSha, afterSha: change.afterSha, commitSha: change.commitSha, actor } });
    if (input.validationResults) {
      for (const result of input.validationResults) await tx.deliveryValidation.create({ data: { deliveryRunId: run.id, command: result.command, provider: null, headSha: input.headSha, status: result.status === "passed" ? DeliveryValidationStatus.passed : result.status === "failed" ? DeliveryValidationStatus.failed : DeliveryValidationStatus.skipped, summary: result.summary } });
    }
    const status = plan.status === DeliveryStatus.pull_request_open ? plan.status : input.readyForReview ? DeliveryStatus.validating : plan.status;
    assertFeatureDeliveryTransition(plan.status, status);
    await tx.deliveryRun.update({ where: { id: run.id }, data: { status, headSha: input.headSha, updatedBy: actor } });
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status, updatedBy: actor }, include: planInclude });
    await emit(tx, project.id, plan.id, "delivery.progress.recorded", { actor, runId: run.id, note: input.note, changeCount: changes.length, status });
    return row;
  });
  return toDto(project.slug, updated);
};
export const recordFeatureDeliveryActionValidation = async (projectIdOrSlug: string, deliveryId: string, evidence: FeatureValidationEvidence, actor = "chatgpt") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  const run = plan.runs[0];
  if (!run || plan.approvalState !== ApprovalState.approved || !canSyncFeatureDeliveryValidation(plan.status)) throw new Error("FEATURE_DELIVERY_PROGRESS_FORBIDDEN");
  const nextStatus = statusAfterFeatureDeliveryValidationSync(plan.status) === "pull_request_open"
    ? DeliveryStatus.pull_request_open
    : DeliveryStatus.validating;
  assertFeatureDeliveryTransition(plan.status, nextStatus);
  const command = actionValidationCommand(evidence.workflowPath);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.deliveryValidation.create({ data: { deliveryRunId: run.id, command, status: DeliveryValidationStatus.passed, provider: "gitea_actions", externalRunId: String(evidence.runId), externalUrl: evidence.url, checkName: `run-${evidence.runNumber}`, headSha: evidence.headSha, summary: evidence.workflowPath, verifiedAt: new Date(evidence.verifiedAt) } });
    await tx.deliveryRun.update({ where: { id: run.id }, data: { status: nextStatus, headSha: evidence.headSha, updatedBy: actor } });
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: nextStatus, updatedBy: actor }, include: planInclude });
    await emit(tx, project.id, plan.id, "delivery.validation.passed", { actor, runId: run.id, headSha: evidence.headSha, externalRunId: evidence.runId });
    return row;
  });
  return toDto(project.slug, updated);
};
export const openFeatureDeliveryPullRequest = async (projectIdOrSlug: string, deliveryId: string, pullRequest: { number: number; url: string; title: string }, actor = "chatgpt") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  const run = plan.runs[0];
  if (!run || plan.approvalState !== ApprovalState.approved || plan.status !== DeliveryStatus.validating) throw new Error("FEATURE_DELIVERY_COMPLETION_FORBIDDEN");
  assertFeatureDeliveryTransition(plan.status, DeliveryStatus.pull_request_open);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.deliveryRun.update({ where: { id: run.id }, data: { status: DeliveryStatus.pull_request_open, pullRequestNumber: pullRequest.number, pullRequestUrl: pullRequest.url, pullRequestTitle: pullRequest.title, pullRequestState: "open", pullRequestOpenedAt: new Date(), updatedBy: actor } });
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: DeliveryStatus.pull_request_open, updatedBy: actor }, include: planInclude });
    await emit(tx, project.id, plan.id, "delivery.pull_request.opened", { actor, runId: run.id, pullRequest });
    return row;
  });
  return toDto(project.slug, updated);
};
/** Compatibility export: opening a PR no longer marks the delivery completed. */
export const completeFeatureDelivery = openFeatureDeliveryPullRequest;
export const reconcileFeatureDeliveryPullRequest = async (input: { owner: string; repository: string; number: number; state: "open" | "closed"; merged: boolean; mergeCommitSha?: string; headSha?: string; mergedAt?: string; actor?: string }) => {
  const run = await prisma.deliveryRun.findFirst({ where: { pullRequestNumber: input.number, repositoryLink: { owner: input.owner, repository: input.repository } }, include: { deliveryPlan: true } });
  if (!run) return undefined;
  const actor = input.actor ?? "gitea-webhook";
  const status = input.merged ? DeliveryStatus.merged : input.state === "closed" ? DeliveryStatus.failed : DeliveryStatus.pull_request_open;
  assertFeatureDeliveryTransition(run.deliveryPlan.status, status);
  await prisma.$transaction(async (tx) => {
    await tx.deliveryRun.update({ where: { id: run.id }, data: { status, pullRequestState: input.merged ? "merged" : input.state, mergeCommitSha: input.mergeCommitSha, headSha: input.headSha, mergedAt: input.merged ? new Date(input.mergedAt ?? Date.now()) : undefined, completedAt: input.merged ? new Date(input.mergedAt ?? Date.now()) : input.state === "closed" ? new Date() : undefined, updatedBy: actor } });
    await tx.deliveryPlan.update({ where: { id: run.deliveryPlanId }, data: { status, updatedBy: actor } });
    if (run.deliveryPlan.initiativeId) await tx.initiative.update({ where: { id: run.deliveryPlan.initiativeId }, data: { status: input.merged ? "complete" : input.state === "closed" ? "paused" : "active", updatedBy: actor } });
    await emit(tx, run.deliveryPlan.projectId, run.deliveryPlanId, input.merged ? "delivery.pull_request.merged" : input.state === "closed" ? "delivery.pull_request.closed" : "delivery.pull_request.updated", { actor, runId: run.id, ...input });
  });
  return getFeatureDelivery(run.deliveryPlan.projectId, run.deliveryPlanId);
};

/** Store server-validated native protected-source merge evidence after Gitea confirms the merge. */
export const recordFeatureDeliverySourceReviewEvidence = async (input: {
  owner: string; repository: string; repositoryId: number; policySha256: string; branch: string; defaultBranch: string;
  baseSha: string; pullRequestNumber: number; headSha: string; mergeCommitSha: string; mergedAt: string; actor?: string;
}): Promise<void> => {
  const mergedAtDate = new Date(input.mergedAt);
  if (!Number.isFinite(mergedAtDate.getTime())) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_INVALID");
  const verifiedAt = new Date();
  const evidence: ProtectedSourceReviewEvidence = {
    provider: "protected_source", repositoryId: input.repositoryId, policySha256: input.policySha256,
    branch: input.branch, defaultBranch: input.defaultBranch, baseSha: input.baseSha,
    pullRequestNumber: input.pullRequestNumber, headSha: input.headSha, mergeCommitSha: input.mergeCommitSha,
    mergedAt: mergedAtDate.toISOString(), verifiedAt: verifiedAt.toISOString(),
  };
  if (!isProtectedSourceReviewEvidence(evidence)) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_INVALID");
  const actor = input.actor ?? "system:protected-source-merge";
  await prisma.$transaction(async (tx) => {
    const run = await tx.deliveryRun.findFirst({
      where: { pullRequestNumber: input.pullRequestNumber, repositoryLink: { owner: input.owner, repository: input.repository } },
      include: { deliveryPlan: true, repositoryLink: true, validations: { where: { command: sourceReviewCommand, provider: "protected_source" } } },
    });
    if (!run || run.status !== DeliveryStatus.merged && run.status !== DeliveryStatus.verified && run.status !== DeliveryStatus.released
        || run.deliveryPlan.status !== DeliveryStatus.merged && run.deliveryPlan.status !== DeliveryStatus.verified && run.deliveryPlan.status !== DeliveryStatus.released
        || run.branch !== evidence.branch || run.baseBranch !== evidence.defaultBranch || run.headSha !== evidence.headSha
        || run.pullRequestNumber !== evidence.pullRequestNumber || run.mergeCommitSha !== evidence.mergeCommitSha
        || !run.mergedAt || run.mergedAt.toISOString() !== evidence.mergedAt) throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_BINDING_MISMATCH");
    const existing = run.validations.find((entry) => entry.command === sourceReviewCommand && entry.provider === "protected_source");
    if (existing) {
      let existingEvidence: unknown;
      try { existingEvidence = existing.summary ? JSON.parse(existing.summary) : undefined; } catch { existingEvidence = undefined; }
      if (!isProtectedSourceReviewEvidence(existingEvidence) || existing.headSha !== evidence.headSha
          || JSON.stringify({ ...existingEvidence, verifiedAt: undefined }) !== JSON.stringify({ ...evidence, verifiedAt: undefined })) {
        throw new Error("FEATURE_DELIVERY_SOURCE_RECEIPT_CONFLICT");
      }
      return;
    }
    await tx.deliveryValidation.create({ data: {
      deliveryRunId: run.id, command: sourceReviewCommand, status: DeliveryValidationStatus.passed,
      provider: "protected_source", headSha: evidence.headSha, summary: JSON.stringify(evidence), verifiedAt,
    } });
    await emit(tx, run.deliveryPlan.projectId, run.deliveryPlanId, "delivery.source_review.verified", {
      actor, runId: run.id, repositoryId: evidence.repositoryId, pullRequestNumber: evidence.pullRequestNumber,
      policySha256: evidence.policySha256, headSha: evidence.headSha, mergeCommitSha: evidence.mergeCommitSha,
    });
  });
};
export const markFeatureDeliveryVerified = async (projectIdOrSlug: string, deliveryId: string, actor = "system") => {
  const { project, plan } = await getDeliveryRow(projectIdOrSlug, deliveryId);
  const run = plan.runs[0];
  if (!run || plan.status !== DeliveryStatus.merged) throw new Error("FEATURE_DELIVERY_NOT_MERGED");
  assertFeatureDeliveryTransition(plan.status, DeliveryStatus.verified);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.deliveryRun.update({ where: { id: run.id }, data: { status: DeliveryStatus.verified, verifiedAt: new Date(), completedAt: new Date(), updatedBy: actor } });
    const row = await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: DeliveryStatus.verified, updatedBy: actor }, include: planInclude });
    await emit(tx, project.id, plan.id, "delivery.verified", { actor, runId: run.id, mergeCommitSha: run.mergeCommitSha });
    return row;
  });
  return toDto(project.slug, updated);
};
