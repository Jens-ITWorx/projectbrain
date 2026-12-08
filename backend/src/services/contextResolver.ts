import { createHash } from "node:crypto";
import { prisma } from "../db/prisma.js";

export type ContextResolverInput = {
  focus?: string;
  maxItems?: number;
  cursor?: string;
  characterBudget?: number;
};

const boundedText = (value: string | null | undefined, maximum: number) => {
  if (!value) return value;
  return value.length <= maximum ? value : `${value.slice(0, maximum - 1)}…`;
};

const cursorOffset = (cursor?: string) => {
  const value = Number.parseInt(cursor ?? "0", 10);
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
};

type ResumeDelivery = {
  id: string;
  title: string;
  status: string;
  approvalState: string;
  runs?: Array<{ branch?: string | null; headSha?: string | null; pullRequestNumber?: number | null; status?: string | null }>;
};
type ResumeRepository = { id: string; owner: string; repository: string; accessMode: string; defaultBranch: string };
type ResumeReview = { id: string; priority: string; updatedAt: Date | string };

const completedDeliveryStatuses = new Set(["verified", "released", "cancelled", "superseded"]);

export const buildProjectContextResume = (
  repositories: ResumeRepository[],
  deliveries: ResumeDelivery[],
  pendingReviews: ResumeReview[],
  projectUpdatedAt?: Date | string,
) => {
  const priority: Record<string, number> = { pull_request_open: 0, validating: 1, executing: 2, merged: 3, approved: 4, awaiting_approval: 5 };
  const activeDelivery = deliveries.filter((delivery) => !completedDeliveryStatuses.has(delivery.status))
    .sort((left, right) => (priority[left.status] ?? 6) - (priority[right.status] ?? 6))[0];
  const run = activeDelivery?.runs?.[0];
  let nextAction: Record<string, unknown>;
  if (!repositories.length) {
    nextAction = { type: "onboard-repository", reason: "This project has no linked Gitea repository." };
  } else if (activeDelivery?.approvalState === "pending" || activeDelivery?.status === "awaiting_approval") {
    nextAction = { type: "review-delivery-plan", deliveryId: activeDelivery.id, reason: "The next delivery plan is waiting for owner approval." };
  } else if (activeDelivery?.status === "approved") {
    nextAction = { type: "start-delivery", deliveryId: activeDelivery.id, reason: "The delivery is approved and ready for an isolated branch." };
  } else if (activeDelivery?.status === "executing") {
    nextAction = { type: "continue-implementation", deliveryId: activeDelivery.id, branch: run?.branch, reason: "Resume the active delivery from durable repository state." };
  } else if (activeDelivery?.status === "validating") {
    nextAction = { type: "sync-validation", deliveryId: activeDelivery.id, branch: run?.branch, reason: "Wait for or synchronize managed validation for the exact branch head." };
  } else if (activeDelivery?.status === "pull_request_open") {
    nextAction = { type: "review-and-merge", deliveryId: activeDelivery.id, pullRequestNumber: run?.pullRequestNumber, reason: "The delivery has an open pull request ready for review." };
  } else if (activeDelivery?.status === "merged") {
    nextAction = { type: "verify-merge", deliveryId: activeDelivery.id, reason: "Post-merge verification is still pending." };
  } else if (activeDelivery) {
    nextAction = { type: "inspect-delivery", deliveryId: activeDelivery.id, reason: `The active delivery is ${activeDelivery.status}.` };
  } else if (pendingReviews.length) {
    nextAction = { type: "review-project-candidates", reviewId: pendingReviews[0].id, reason: "ProjectBrain has reviewable candidate knowledge." };
  } else {
    nextAction = { type: "select-or-plan-delivery", reason: "No active delivery or pending review needs attention." };
  }

  const state = {
    repositories: repositories.map(({ id, accessMode, defaultBranch }) => ({ id, accessMode, defaultBranch })),
    deliveries: deliveries.map(({ id, status, approvalState, runs }) => ({ id, status, approvalState, run: runs?.[0] })),
    pendingReviews: pendingReviews.map(({ id, priority, updatedAt }) => ({ id, priority, updatedAt })),
    projectUpdatedAt,
  };
  return {
    stateVersion: createHash("sha256").update(JSON.stringify(state)).digest("hex").slice(0, 24),
    repositoryCount: repositories.length,
    pendingReviewCount: pendingReviews.length,
    activeDelivery: activeDelivery ? { id: activeDelivery.id, title: activeDelivery.title, status: activeDelivery.status, approvalState: activeDelivery.approvalState, branch: run?.branch, headSha: run?.headSha, pullRequestNumber: run?.pullRequestNumber } : null,
    nextAction,
  };
};

export const resolveProjectContext = async (projectId: string, input: ContextResolverInput = {}) => {
  const take = Math.min(Math.max(input.maxItems ?? 10, 1), 25);
  const skip = cursorOffset(input.cursor);
  const characterBudget = Math.min(Math.max(input.characterBudget ?? 24_000, 4_000), 80_000);
  const focus = input.focus?.trim();
  const titleFilter = focus ? { contains: focus, mode: "insensitive" as const } : undefined;

  const [project, repositories, contextPacks, deliveries, memoryRules, knowledge, documentation, pendingReviews, openPullRequest] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: {
      id: true, slug: true, name: true, description: true, domain: true, status: true, updatedAt: true,
      dna: { select: { vision: true, goalsJson: true, nonGoalsJson: true, targetAudience: true, principlesJson: true, metricsJson: true, maturityStage: true, revision: true, updatedAt: true } },
      workspaceState: { select: { activeContextPackId: true, primaryObjective: true, activeSection: true, notesJson: true, updatedAt: true } },
    } }),
    prisma.giteaRepositoryLink.findMany({ where: { projectId }, orderBy: [{ isPrimary: "desc" }, { role: "asc" }], select: { id: true, owner: true, repository: true, role: true, isPrimary: true, defaultBranch: true, accessMode: true, syncStatus: true, lastSyncAt: true } }),
    prisma.contextPack.findMany({ where: { projectId, deletedAt: null, ...(titleFilter ? { title: titleFilter } : {}) }, orderBy: [{ approvalState: "desc" }, { updatedAt: "desc" }], skip, take, select: { id: true, slug: true, title: true, summary: true, category: true, confidence: true, approvalState: true, updatedAt: true } }),
    prisma.deliveryPlan.findMany({ where: { projectId, ...(titleFilter ? { title: titleFilter } : {}) }, orderBy: { updatedAt: "desc" }, skip, take, select: { id: true, slug: true, title: true, intent: true, status: true, approvalState: true, version: true, updatedAt: true, runs: { orderBy: { createdAt: "desc" }, take: 1, select: { branch: true, headSha: true, pullRequestNumber: true, pullRequestUrl: true, status: true } } } }),
    prisma.memoryRule.findMany({ where: { projectId, deletedAt: null, includeInContextPacks: true, approvalState: "approved", ...(titleFilter ? { OR: [{ title: titleFilter }, { rule: titleFilter }] } : {}) }, orderBy: [{ severity: "desc" }, { updatedAt: "desc" }], skip, take, select: { id: true, title: true, rule: true, scope: true, category: true, severity: true, confidence: true, updatedAt: true } }),
    prisma.knowledgeItem.findMany({ where: { projectId, deletedAt: null, approvalState: "approved", ...(titleFilter ? { OR: [{ title: titleFilter }, { content: titleFilter }] } : {}) }, orderBy: [{ confidence: "desc" }, { updatedAt: "desc" }], skip, take, select: { id: true, title: true, category: true, content: true, source: true, confidence: true, verificationState: true, updatedAt: true } }),
    prisma.documentationItem.findMany({ where: { projectId, deletedAt: null, approvalState: "approved", ...(titleFilter ? { OR: [{ title: titleFilter }, { content: titleFilter }] } : {}) }, orderBy: { updatedAt: "desc" }, skip, take, select: { id: true, title: true, kind: true, status: true, content: true, updatedAt: true } }),
    prisma.reviewQueueItem.findMany({ where: { projectId, deletedAt: null, status: "pending", ...(titleFilter ? { OR: [{ title: titleFilter }, { description: titleFilter }] } : {}) }, orderBy: [{ priority: "asc" }, { updatedAt: "desc" }], skip, take, select: { id: true, title: true, description: true, type: true, priority: true, confidence: true, suggestedAction: true, updatedAt: true } }),
    prisma.deliveryPlan.findFirst({ where: { projectId, status: "pull_request_open" }, orderBy: { updatedAt: "asc" }, select: { id: true, title: true, status: true, approvalState: true, runs: { orderBy: { createdAt: "desc" }, take: 1, select: { branch: true, headSha: true, pullRequestNumber: true, status: true } } } }),
  ]);
  if (!project) throw new Error("PROJECT_NOT_FOUND");

  const hasMore = [contextPacks, deliveries, memoryRules, knowledge, documentation, pendingReviews]
    .some((items) => items.length === take);
  const resume = buildProjectContextResume(repositories, openPullRequest ? [openPullRequest, ...deliveries.filter((delivery) => delivery.id !== openPullRequest.id)] : deliveries, pendingReviews, project.updatedAt);

  const payload = {
    resolver: { focus: focus || null, characterBudget, pageSize: take, cursor: String(skip), ...(hasMore ? { nextCursor: String(skip + take) } : {}), generatedAt: new Date().toISOString(), truthPolicy: "Only approved knowledge, documentation and memory rules are included as project truth; pending reviews remain candidates." },
    resume,
    project,
    repositories,
    contextPacks: contextPacks.map((item) => ({ ...item, summary: boundedText(item.summary, 1_500) })),
    deliveries,
    acceptedTruth: {
      memoryRules: memoryRules.map((item) => ({ ...item, rule: boundedText(item.rule, 1_500) })),
      knowledge: knowledge.map((item) => ({ ...item, content: boundedText(item.content, 2_000) })),
      documentation: documentation.map((item) => ({ ...item, content: boundedText(item.content, 2_000) })),
    },
    candidates: { pendingReviews: pendingReviews.map((item) => ({ ...item, description: boundedText(item.description, 1_200), suggestedAction: boundedText(item.suggestedAction, 800) })) },
  };

  const serialized = JSON.stringify(payload);
  return serialized.length <= characterBudget
    ? { ...payload, resolver: { ...payload.resolver, approximateCharacters: serialized.length, truncated: false } }
    : { ...payload, acceptedTruth: { memoryRules: payload.acceptedTruth.memoryRules.slice(0, 3), knowledge: payload.acceptedTruth.knowledge.slice(0, 3), documentation: payload.acceptedTruth.documentation.slice(0, 3) }, candidates: { pendingReviews: payload.candidates.pendingReviews.slice(0, 3) }, resolver: { ...payload.resolver, approximateCharacters: serialized.length, truncated: true, truncationReason: "character_budget", nextCursor: String(skip + Math.min(take, 3)) } };
};
