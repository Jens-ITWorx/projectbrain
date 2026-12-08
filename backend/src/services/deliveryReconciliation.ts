import { prisma } from "../db/prisma.js";
import { GiteaApiError, type GiteaClient } from "../integrations/gitea/client.js";
import { getFeatureDelivery, reconcileFeatureDeliveryPullRequest } from "../repositories/featureDeliveryRepository.js";
import { resolveProjectContext, type ContextResolverInput } from "./contextResolver.js";

export const resolveReconciledProjectContext = async (client: GiteaClient, projectId: string, input: ContextResolverInput) => {
  const context = await resolveProjectContext(projectId, input);
  if (!context.resume.activeDelivery) return context;
  try {
    const delivery = await refreshDeliveryFromGitea(client, projectId, context.resume.activeDelivery.id);
    return delivery.spec.status === context.resume.activeDelivery.status ? context : resolveProjectContext(projectId, input);
  } catch {
    return { ...context, resume: { ...context.resume, nextAction: { type: "reconcile-delivery", deliveryId: context.resume.activeDelivery.id, reason: "Repository state could not be verified. Inspect the existing delivery and PR before writing or creating another branch." } } };
  }
};

export const refreshDeliveryFromGitea = async (client: GiteaClient, projectId: string, deliveryId: string) => {
  const delivery = await getFeatureDelivery(projectId, deliveryId);
  if (["verified", "released", "superseded", "cancelled"].includes(delivery.spec.status)) return delivery;
  const plan = await prisma.deliveryPlan.findFirstOrThrow({ where: { project: { OR: [{ id: projectId }, { slug: projectId }] }, OR: [{ id: deliveryId }, { slug: deliveryId }] }, include: { runs: { orderBy: { createdAt: "desc" }, take: 1, include: { repositoryLink: true } } } });
  const run = plan.runs[0];
  if (!run) return delivery;
  const link = run.repositoryLink;
  if (run.pullRequestNumber) {
    const pr = await client.getPullRequest(link.owner, link.repository, run.pullRequestNumber);
    if (pr.head.ref !== run.branch || pr.base.ref !== link.defaultBranch) return delivery;
    if (pr.merged || pr.state === "closed") return await reconcileFeatureDeliveryPullRequest({ owner: link.owner, repository: link.repository, number: pr.number, state: "closed", merged: pr.merged, headSha: pr.head.sha, mergeCommitSha: pr.merge_commit_sha, mergedAt: pr.merged_at, actor: "system:gitea-reconciliation" }) ?? delivery;
    return delivery;
  }
  if (!run.headSha || !["executing", "validating"].includes(delivery.spec.status)) return delivery;
  try { await client.getBranch(link.owner, link.repository, run.branch); return delivery; }
  catch (error) { if (!(error instanceof GiteaApiError && error.status === 404)) throw error; }
  const base = await client.getBranch(link.owner, link.repository, link.defaultBranch);
  // An empty two-dot comparison proves the recorded head is already reachable
  // from main. A missing branch alone is never completion evidence.
  const comparison = await client.compareCommits(link.owner, link.repository, base.commit.id, run.headSha);
  if (comparison.total_commits !== 0) return delivery;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.deliveryRun.updateMany({ where: { id: run.id, status: run.status, headSha: run.headSha }, data: { status: "superseded", mergeCommitSha: base.commit.id, completedAt: new Date(), updatedBy: "system:gitea-reconciliation" } });
    if (!updated.count) return;
    await tx.deliveryPlan.update({ where: { id: plan.id }, data: { status: "superseded", reviewFeedback: `Recorded work ${run.headSha} is included in default branch ${base.commit.id}; the original branch was removed. Separate delivery validation is not inferred.`, updatedBy: "system:gitea-reconciliation" } });
  });
  return getFeatureDelivery(projectId, deliveryId);
};
