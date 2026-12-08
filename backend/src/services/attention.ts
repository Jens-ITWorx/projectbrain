import { FindingSeverity, FindingStatus } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { getProjectWorkGraph } from "./workGraph.js";
import { getProjectKnowledge } from "./projectKnowledge.js";
import { getAutonomyState } from "../repositories/autonomyRepository.js";
import { humanAttentionReviewWhere } from "../repositories/reviewAttentionPolicy.js";
import { summarizeHumanBlocker } from "@projectbrain/contracts";

export type AttentionItem = {
  id: string;
  rootCauseKey: string;
  kind: "decision" | "approval" | "conflict" | "escalated_recovery" | "capability" | "acceptance";
  title: string;
  summary: string;
  severity: "info" | "warning" | "critical";
  route: string;
  actions: Array<"resolve" | "choose" | "approve" | "reject" | "defer" | "inspect">;
  actionable?: boolean;
  createdAt: string;
};

const dedupe = (items: AttentionItem[]) => Array.from(new Map(items.map((item) => [item.rootCauseKey, item])).values()).sort((left, right) => (right.severity === "critical" ? 3 : right.severity === "warning" ? 2 : 1) - (left.severity === "critical" ? 3 : left.severity === "warning" ? 2 : 1) || right.createdAt.localeCompare(left.createdAt));

export const deliveryApprovalAttention = (projectId: string, delivery: { id: string; title: string; updatedAt: Date; initiative: { id: string; slug: string | null; projectId: string; deletedAt: Date | null } | null }): AttentionItem => {
  const initiative = delivery.initiative?.projectId === projectId && delivery.initiative.deletedAt === null ? delivery.initiative : undefined;
  const routeId = initiative?.slug || initiative?.id;
  return { id: `approval:${delivery.id}`, rootCauseKey: `approval:${delivery.id}`, kind: "approval", title: routeId ? `Approve ${delivery.title}` : "Gekoppelde opdracht ontbreekt", summary: routeId ? "This delivery is ready but needs an explicit approval before repository work starts." : `Voor “${delivery.title}” ontbreekt de gekoppelde opdracht. Deze approval kan hier niet worden geopend.`, severity: "warning", route: routeId ? `/projects/${projectId}/initiatives/${encodeURIComponent(routeId)}` : `/projects/${projectId}/attention`, ...(routeId ? {} : { actionable: false }), actions: routeId ? ["approve", "reject", "defer", "inspect"] : [], createdAt: delivery.updatedAt.toISOString() };
};

export const getProjectAttention = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] }, select: { id: true, slug: true, reviewQueueItems: { where: humanAttentionReviewWhere, select: { id: true, title: true, description: true, priority: true, createdAt: true, type: true } }, deliveryPlans: { where: { status: "awaiting_approval", approvalState: "pending" }, select: { id: true, title: true, initiativeId: true, initiative: { select: { id: true, slug: true, projectId: true, deletedAt: true } }, updatedAt: true } }, repositoryFindings: { where: { status: { in: [FindingStatus.new, FindingStatus.regressed] }, severity: FindingSeverity.critical }, orderBy: [{ riskScore: "desc" }, { updatedAt: "asc" }], take: 20, select: { id: true, fingerprint: true, title: true, message: true, status: true, updatedAt: true } } } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const [graph, knowledge, autonomy] = await Promise.all([getProjectWorkGraph(project.id), getProjectKnowledge(project.id), getAutonomyState(project.id)]);
  const items: AttentionItem[] = [
    ...project.reviewQueueItems.map((item) => ({ id: `review:${item.id}`, rootCauseKey: `review:${item.type}:${item.title.toLowerCase()}`, kind: "decision" as const, title: item.title, summary: item.description, severity: item.priority === "critical" ? "critical" as const : item.priority === "high" ? "warning" as const : "info" as const, route: `/projects/${project.id}/review-queue?reviewItemId=${encodeURIComponent(item.id)}`, actions: ["choose", "approve", "reject", "defer", "inspect"] as AttentionItem["actions"], createdAt: item.createdAt.toISOString() })),
    ...project.deliveryPlans.map((delivery) => deliveryApprovalAttention(project.id, delivery)),
    // Delivery approvals and review items already have a dedicated human item.
    // Excluding their projected graph nodes prevents one cause appearing twice.
    ...graph.blockers.filter((node) => !["attention", "delivery"].includes(node.source) && (node.executionEligibility === "needs_user" || node.blockReason?.toLowerCase().includes("escalat"))).map((node) => ({ id: `work:${node.id}`, rootCauseKey: `work:${node.id}`, kind: "escalated_recovery" as const, title: node.title, summary: summarizeHumanBlocker(node.blockReason), severity: "critical" as const, route: `/projects/${project.id}/attention`, actions: ["resolve", "defer", "inspect"] as AttentionItem["actions"], createdAt: node.updatedAt })),
    ...project.repositoryFindings.map((finding) => ({ id: `finding:${finding.id}`, rootCauseKey: `finding:${finding.fingerprint}`, kind: "acceptance" as const, title: finding.title, summary: `${finding.status === FindingStatus.regressed ? "A previously resolved critical finding has returned" : "A critical repository finding needs triage"}: ${finding.message}`, severity: "critical" as const, route: `/projects/${project.id}/findings?finding=${encodeURIComponent(finding.id)}`, actions: ["choose", "defer", "inspect"] as AttentionItem["actions"], createdAt: finding.updatedAt.toISOString() })),
    ...(autonomy.blocker?.kind === "human" ? [{ id: "autonomy:human-blocker", rootCauseKey: "autonomy:human-blocker", kind: "capability" as const, title: "Auto Mode wacht op jouw actie", summary: summarizeHumanBlocker(autonomy.blocker.reason), severity: "critical" as const, route: `/projects/${project.id}/auto`, actions: ["resolve", "choose", "inspect"] as AttentionItem["actions"], createdAt: autonomy.blocker.at } satisfies AttentionItem] : []),
    ...knowledge.conflicts.filter((conflict) => conflict.status === "attention").map((conflict) => ({ id: conflict.id, rootCauseKey: conflict.id, kind: "conflict" as const, title: "Project truth conflict", summary: conflict.summary, severity: "warning" as const, route: `/projects/${project.slug}/knowledge?conflict=${encodeURIComponent(conflict.id)}`, actions: ["choose", "resolve", "defer", "inspect"] as AttentionItem["actions"], createdAt: knowledge.generatedAt })),
  ];
  const deduped = dedupe(items);
  return { projectId: project.id, generatedAt: new Date().toISOString(), items: deduped, total: deduped.length, summary: deduped.length ? `${deduped.length} actionable human item(s) remain.` : "No human action is currently required." };
};
