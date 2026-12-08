import { prisma } from "../db/prisma.js";

export type EvidenceGraphNode = { id: string; type: string; label: string; status: string; reference?: string; evidence?: string[] };
export type EvidenceGraphEdge = { from: string; to: string; relation: string };

export type EvidenceGraph = {
  generatedAt: string;
  nodes: EvidenceGraphNode[];
  edges: EvidenceGraphEdge[];
  chains: Array<{ workId: string; title: string; status: string; stages: Array<{ type: string; label: string; status: string; nodeId: string }> }>;
};

const asRecord = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const containsReference = (value: unknown, reference: string): boolean => {
  if (typeof value === "string") return value === reference;
  if (Array.isArray(value)) return value.some((item) => containsReference(item, reference));
  if (value && typeof value === "object") return Object.values(value as Record<string, unknown>).some((item) => containsReference(item, reference));
  return false;
};

export const getProjectEvidenceGraph = async (projectIdOrSlug: string): Promise<EvidenceGraph> => {
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }], deletedAt: null }, select: { id: true } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const [work, deliveries, releaseEvidence] = await Promise.all([
    prisma.workGraphNode.findMany({ where: { projectId: project.id, scope: { in: ["required", "committed"] } }, include: { evidence: true }, orderBy: { updatedAt: "desc" }, take: 300 }),
    prisma.deliveryPlan.findMany({ where: { projectId: project.id }, orderBy: { updatedAt: "desc" }, take: 200, include: { runs: { orderBy: { createdAt: "desc" }, take: 3, include: { validations: true, changes: true } } } }),
    prisma.releaseEvidenceRecord.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { capturedAt: "desc" }, take: 200 }),
  ]);
  const nodes: EvidenceGraphNode[] = [];
  const edges: EvidenceGraphEdge[] = [];
  const addNode = (node: EvidenceGraphNode) => { if (!nodes.some((existing) => existing.id === node.id)) nodes.push(node); };
  const addEdge = (from: string, to: string, relation: string) => { if (!edges.some((edge) => edge.from === from && edge.to === to && edge.relation === relation)) edges.push({ from, to, relation }); };
  const chains: EvidenceGraph["chains"] = [];
  for (const item of work) {
    const workId = `work:${item.id}`;
    addNode({ id: workId, type: "work", label: item.title, status: item.canonicalLifecycle, reference: item.sourceId, evidence: item.evidence.map((evidence) => evidence.summary) });
    const metadata = asRecord(item.metadataJson);
    const linkedDeliveryId = [metadata.deliveryId, metadata.linkedDeliveryId, metadata.initiativeId].find((value): value is string => typeof value === "string");
    const matchingDeliveries = deliveries.filter((delivery) => delivery.id === item.sourceId || delivery.id === linkedDeliveryId || delivery.title === item.title || delivery.initiativeId === item.sourceId);
    const stages: EvidenceGraph["chains"][number]["stages"] = [{ type: "work", label: item.title, status: item.canonicalLifecycle, nodeId: workId }];
    for (const delivery of matchingDeliveries) {
      const deliveryId = `delivery:${delivery.id}`;
      addNode({ id: deliveryId, type: "delivery", label: delivery.title, status: delivery.status, reference: delivery.id });
      addEdge(workId, deliveryId, "delivered-by");
      stages.push({ type: "delivery", label: delivery.title, status: delivery.status, nodeId: deliveryId });
      for (const run of delivery.runs) {
        const headSha = run.headSha;
        const commitId = headSha ? `commit:${headSha}` : undefined;
        if (headSha && commitId) { addNode({ id: commitId, type: "commit", label: headSha, status: run.status, reference: headSha }); addEdge(deliveryId, commitId, "implemented-as"); stages.push({ type: "commit", label: headSha, status: run.status, nodeId: commitId }); }
        for (const validation of run.validations) {
          const validationId = `validation:${validation.id}`;
          addNode({ id: validationId, type: "validation", label: validation.command, status: validation.status, reference: validation.id });
          addEdge(commitId ?? deliveryId, validationId, "validated-by");
          stages.push({ type: "validation", label: validation.command, status: validation.status, nodeId: validationId });
        }
        if (run.pullRequestNumber) {
          const prId = `pr:${delivery.id}:${run.pullRequestNumber}`;
          addNode({ id: prId, type: "pull_request", label: `PR #${run.pullRequestNumber}`, status: run.pullRequestState ?? run.status, reference: run.pullRequestUrl ?? undefined });
          addEdge(commitId ?? deliveryId, prId, "reviewed-by"); stages.push({ type: "pull_request", label: `PR #${run.pullRequestNumber}`, status: run.pullRequestState ?? run.status, nodeId: prId });
        }
        if (run.mergeCommitSha) {
          const mergeId = `merge:${run.mergeCommitSha}`;
          addNode({ id: mergeId, type: "merge", label: run.mergeCommitSha, status: "merged", reference: run.mergeCommitSha });
          addEdge(commitId ?? deliveryId, mergeId, "merged-as"); stages.push({ type: "merge", label: run.mergeCommitSha, status: "merged", nodeId: mergeId });
        }
      }
      for (const evidence of releaseEvidence.filter((record) => containsReference(record.metadataJson, delivery.id)).slice(0, 5)) {
        const evidenceId = `release-evidence:${evidence.id}`;
        addNode({ id: evidenceId, type: evidence.kind, label: evidence.title, status: evidence.verificationState, reference: evidence.id });
        addEdge(deliveryId, evidenceId, "proved-by"); stages.push({ type: evidence.kind, label: evidence.title, status: evidence.verificationState, nodeId: evidenceId });
      }
    }
    chains.push({ workId, title: item.title, status: item.canonicalLifecycle, stages });
  }
  return { generatedAt: new Date().toISOString(), nodes, edges, chains };
};
