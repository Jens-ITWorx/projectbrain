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

/**
 * The page where this work item can really be handled; never the inbox itself.
 * Pages use public ids, work items carry database ids: pass the public id of an
 * opdracht or feature as target, without one the link opens a page that surely exists.
 */
export const workItemRoute = (projectSlug: string, node: { source: string; sourceId?: string | null }, target?: string) => {
  if (node.source === "roadmap" && target) return `/projects/${projectSlug}/initiatives/${encodeURIComponent(target)}`;
  if (node.source === "feature") return `/projects/${projectSlug}/features${target ? `/${encodeURIComponent(target)}` : ""}`;
  if (node.source === "finding") return `/projects/${projectSlug}/findings${node.sourceId ? `?finding=${encodeURIComponent(node.sourceId)}` : ""}`;
  return `/projects/${projectSlug}/auto`;
};

export const deliveryApprovalAttention = (projectId: string, delivery: { id: string; title: string; updatedAt: Date; initiative: { id: string; slug: string | null; projectId: string; deletedAt: Date | null } | null }, projectSlug = projectId): AttentionItem => {
  const initiative = delivery.initiative?.projectId === projectId && delivery.initiative.deletedAt === null ? delivery.initiative : undefined;
  const routeId = initiative?.slug || initiative?.id;
  return { id: `approval:${delivery.id}`, rootCauseKey: `approval:${delivery.id}`, kind: "approval", title: routeId ? delivery.title : "Gekoppelde opdracht ontbreekt", summary: routeId ? "Dit plan heeft een hoog risico. ProjectBrain begint pas aan de code na jouw akkoord." : `Voor “${delivery.title}” ontbreekt de gekoppelde opdracht. Dit plan kan hier niet worden geopend.`, severity: "warning", route: routeId ? `/projects/${projectSlug}/initiatives/${encodeURIComponent(routeId)}` : `/projects/${projectSlug}/attention`, ...(routeId ? {} : { actionable: false }), actions: routeId ? ["approve", "reject", "defer", "inspect"] : [], createdAt: delivery.updatedAt.toISOString() };
};

export const getProjectAttention = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] }, select: { id: true, slug: true, reviewQueueItems: { where: humanAttentionReviewWhere, select: { id: true, slug: true, readableId: true, title: true, description: true, priority: true, createdAt: true, type: true } }, deliveryPlans: { where: { status: "awaiting_approval", approvalState: "pending" }, select: { id: true, title: true, initiativeId: true, initiative: { select: { id: true, slug: true, projectId: true, deletedAt: true } }, updatedAt: true } }, repositoryFindings: { where: { status: { in: [FindingStatus.new, FindingStatus.regressed] }, severity: FindingSeverity.critical }, orderBy: [{ riskScore: "desc" }, { updatedAt: "asc" }], take: 20, select: { id: true, fingerprint: true, title: true, message: true, status: true, updatedAt: true } } } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const [graph, knowledge, autonomy] = await Promise.all([getProjectWorkGraph(project.id), getProjectKnowledge(project.id), getAutonomyState(project.id)]);
  const sourceIds = (source: string) => graph.blockers.flatMap((node) => node.source === source && node.sourceId ? [node.sourceId] : []);
  const publicId = { id: true, slug: true, readableId: true } as const;
  const [initiatives, features] = await Promise.all([
    prisma.initiative.findMany({ where: { projectId: project.id, id: { in: sourceIds("roadmap") }, deletedAt: null }, select: publicId }),
    prisma.feature.findMany({ where: { projectId: project.id, id: { in: sourceIds("feature") }, deletedAt: null }, select: publicId }),
  ]);
  const publicIds = new Map([...initiatives, ...features].map((record) => [record.id, record.slug ?? record.readableId ?? record.id]));
  const items: AttentionItem[] = [
    ...project.reviewQueueItems.map((item) => ({ id: `review:${item.id}`, rootCauseKey: `review:${item.type}:${item.title.toLowerCase()}`, kind: "decision" as const, title: item.title, summary: item.description, severity: item.priority === "critical" ? "critical" as const : item.priority === "high" ? "warning" as const : "info" as const, route: `/projects/${project.slug}/review-queue?reviewItemId=${encodeURIComponent(item.slug ?? item.readableId ?? item.id)}`, actions: ["choose", "approve", "reject", "defer", "inspect"] as AttentionItem["actions"], createdAt: item.createdAt.toISOString() })),
    ...project.deliveryPlans.map((delivery) => deliveryApprovalAttention(project.id, delivery, project.slug)),
    // Delivery approvals and review items already have a dedicated human item.
    // Excluding their projected graph nodes prevents one cause appearing twice.
    ...graph.blockers.filter((node) => !["attention", "delivery"].includes(node.source) && (node.executionEligibility === "needs_user" || node.blockReason?.toLowerCase().includes("escalat"))).map((node) => ({ id: `work:${node.id}`, rootCauseKey: `work:${node.id}`, kind: "escalated_recovery" as const, title: node.title, summary: summarizeHumanBlocker(node.blockReason), severity: "critical" as const, route: workItemRoute(project.slug, node, publicIds.get(node.sourceId ?? "")), actions: ["resolve", "defer", "inspect"] as AttentionItem["actions"], createdAt: node.updatedAt })),
    ...project.repositoryFindings.map((finding) => ({ id: `finding:${finding.id}`, rootCauseKey: `finding:${finding.fingerprint}`, kind: "acceptance" as const, title: finding.title, summary: `${finding.status === FindingStatus.regressed ? "Een eerder opgeloste kritieke bevinding is teruggekeerd" : "Een kritieke bevinding vraagt een beslissing"}: ${finding.message}`, severity: "critical" as const, route: `/projects/${project.slug}/findings?finding=${encodeURIComponent(finding.id)}`, actions: ["choose", "defer", "inspect"] as AttentionItem["actions"], createdAt: finding.updatedAt.toISOString() })),
    ...(autonomy.blocker?.kind === "human" ? [{ id: "autonomy:human-blocker", rootCauseKey: "autonomy:human-blocker", kind: "capability" as const, title: "Auto Mode wacht op jouw actie", summary: summarizeHumanBlocker(autonomy.blocker.reason), severity: "critical" as const, route: `/projects/${project.slug}/auto`, actions: ["resolve", "choose", "inspect"] as AttentionItem["actions"], createdAt: autonomy.blocker.at } satisfies AttentionItem] : []),
    ...knowledge.conflicts.filter((conflict) => conflict.status === "attention").map((conflict) => ({ id: conflict.id, rootCauseKey: conflict.id, kind: "conflict" as const, title: "Projectkennis spreekt zichzelf tegen", summary: `${conflict.entryIds.length} bronnen zeggen iets anders over “${conflict.key}”. Kies wat klopt.`, severity: "warning" as const, route: `/projects/${project.slug}/knowledge?conflict=${encodeURIComponent(conflict.id)}`, actions: ["choose", "resolve", "defer", "inspect"] as AttentionItem["actions"], createdAt: knowledge.generatedAt })),
  ];
  const deduped = dedupe(items);
  return { projectId: project.id, generatedAt: new Date().toISOString(), items: deduped, total: deduped.length, summary: deduped.length ? `${deduped.length} ${deduped.length === 1 ? "punt wacht" : "punten wachten"} op jou.` : "Er wacht niets op jou." };
};
