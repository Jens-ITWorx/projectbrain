import type { Prisma } from "@prisma/client";
import { ApprovalState, EvidenceStrength, ReviewStatus, VerificationState } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { listContextPacksForProject } from "./contextPacksRepository.js";
import { getProjectBySlugOrId } from "./projectsRepository.js";
import {
  createBlueprintImpactReportDto,
  createBlueprintNodeRunPreviewDto,
  createBlueprintPlanDto,
  createBlueprintRepoExportBundleDto,
  type BlueprintDepthDto,
  type BlueprintNodeDto,
  type BlueprintPlanDto,
} from "../services/blueprintEngine.js";

const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const toStringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];



type BlueprintDelegate = {
  create: (args: unknown) => Promise<unknown>;
  findFirst: (args: unknown) => Promise<unknown>;
  update: (args: unknown) => Promise<unknown>;
  updateMany: (args: unknown) => Promise<unknown>;
};

type BlueprintPrisma = {
  blueprintGraph: BlueprintDelegate;
  blueprintNode: BlueprintDelegate;
  blueprintNodeRun: BlueprintDelegate;
};

const blueprintDb = prisma as unknown as BlueprintPrisma;

const findProjectRecord = (projectIdOrSlug: string) => prisma.project.findFirst({
  where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] },
  select: { id: true, slug: true, activeContextPackId: true },
});

type BlueprintGraphRecord = {
  id: string;
  slug: string | null;
  readableId: string | null;
  projectId: string;
  project?: { slug: string };
  archetypeId: string;
  archetypeLabel: string;
  depth: string;
  status: string;
  documentRoot: string;
  intakeSummary: string;
  assumptionsJson: Prisma.JsonValue;
  exportManifestJson: Prisma.JsonValue;
  recommendedNextActionsJson: Prisma.JsonValue;
  metadataJson: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  nodes?: BlueprintNodeRecord[];
};

type BlueprintNodeRecord = {
  id: string;
  templateId: string;
  kind: string;
  title: string;
  cluster: string;
  status: string;
  generationOrder: number;
  requiredDepth: string;
  dependsOnJson: Prisma.JsonValue;
  dependencyTitlesJson: Prisma.JsonValue;
  blockedByJson: Prisma.JsonValue;
  outputPath: string;
  purpose: string;
  requiredContextJson: Prisma.JsonValue;
  qualityChecksJson: Prisma.JsonValue;
  producesJson: Prisma.JsonValue;
  promptPreview: string;
  contextSelectionJson: Prisma.JsonValue;
  documentationItemId: string | null;
  reviewItemId: string | null;
  latestRunId: string | null;
  staleReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type BlueprintNodeRunRecord = {
  id: string;
  projectId: string;
  graphId: string;
  nodeId: string;
  status: string;
  generatedBy: string;
  inputSnapshotJson: Prisma.JsonValue;
  prompt: string;
  draftMarkdown: string;
  qualityReportJson: Prisma.JsonValue;
  documentationItemId: string | null;
  reviewItemId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const asContextSelection = (value: Prisma.JsonValue) => isRecord(value) ? value : { selectedContextPackIds: [], candidates: [], decisionSummary: "No context selection metadata stored." };

const recordToNodeDto = (record: BlueprintNodeRecord, projectSlug: string): BlueprintPlanDto["nodes"][number] => ({
  id: record.templateId,
  title: record.title,
  cluster: record.cluster as BlueprintPlanDto["nodes"][number]["cluster"],
  requiredDepth: record.requiredDepth as BlueprintDepthDto,
  dependsOn: toStringArray(record.dependsOnJson),
  outputPath: record.outputPath,
  purpose: record.purpose,
  requiredContext: toStringArray(record.requiredContextJson),
  qualityChecks: toStringArray(record.qualityChecksJson),
  produces: toStringArray(record.producesJson),
  projectId: projectSlug,
  dependencyTitles: toStringArray(record.dependencyTitlesJson),
  blockedBy: toStringArray(record.blockedByJson),
  generationOrder: record.generationOrder,
  status: record.status,
  contextSelection: asContextSelection(record.contextSelectionJson) as BlueprintNodeDto["contextSelection"],
  promptPreview: record.promptPreview,
  exportReady: record.status !== "blocked",
  documentationItemId: record.documentationItemId ?? undefined,
  reviewItemId: record.reviewItemId ?? undefined,
  latestRunId: record.latestRunId ?? undefined,
  staleReason: record.staleReason ?? undefined,
} as BlueprintPlanDto["nodes"][number]);

const recordToPlanDto = (record: BlueprintGraphRecord): BlueprintPlanDto => {
  const projectSlug = record.project?.slug ?? record.projectId;
  const metadata = isRecord(record.metadataJson) ? record.metadataJson : {};
  const nodes = (record.nodes ?? []).sort((left, right) => left.generationOrder - right.generationOrder).map((node) => recordToNodeDto(node, projectSlug));
  const clusterIds = [...new Set(nodes.map((node) => node.cluster))];
  const clusters = clusterIds.map((clusterId) => {
    const clusterNodes = nodes.filter((node) => node.cluster === clusterId);
    return {
      id: clusterId,
      label: String(clusterId).split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "),
      planned: clusterNodes.length,
      ready: clusterNodes.filter((node) => node.status !== "blocked").length,
      blocked: clusterNodes.filter((node) => node.status === "blocked").length,
      exportPaths: clusterNodes.map((node) => node.outputPath),
    };
  });
  return {
    id: record.slug ?? record.readableId ?? record.id,
    projectId: projectSlug,
    archetype: {
      id: record.archetypeId as BlueprintPlanDto["archetype"]["id"],
      label: record.archetypeLabel,
      summary: typeof metadata.archetypeSummary === "string" ? metadata.archetypeSummary : "Persisted blueprint archetype.",
      signals: toStringArray(metadata.archetypeSignals),
      recommendedDepth: (typeof metadata.recommendedDepth === "string" ? metadata.recommendedDepth : record.depth) as BlueprintDepthDto,
      clusters: toStringArray(metadata.archetypeClusters) as BlueprintPlanDto["archetype"]["clusters"],
    },
    depth: record.depth as BlueprintDepthDto,
    status: record.status as BlueprintPlanDto["status"],
    generatedAt: record.createdAt.toISOString(),
    intakeSummary: record.intakeSummary,
    assumptions: toStringArray(record.assumptionsJson),
    documentRoot: record.documentRoot,
    totalNodes: nodes.length,
    readyNodes: nodes.filter((node) => node.status !== "blocked").length,
    blockedNodes: nodes.filter((node) => node.status === "blocked").length,
    clusters,
    nodes,
    exportManifest: toStringArray(record.exportManifestJson),
    recommendedNextActions: toStringArray(record.recommendedNextActionsJson),
  };
};

export const createAndPersistBlueprintPlan = async (projectIdOrSlug: string, depth?: BlueprintDepthDto): Promise<BlueprintPlanDto | undefined> => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const project = await getProjectBySlugOrId(projectIdOrSlug);
  if (!project) return undefined;
  const packs = await listContextPacksForProject(projectIdOrSlug) ?? [];
  const plan = createBlueprintPlanDto(project, packs, depth);
  const now = Date.now().toString(36);
  const slug = `bp-${projectRecord.slug}-${plan.archetype.id}-${plan.depth}-${now}`;

  const graph = await blueprintDb.blueprintGraph.create({
    data: {
      projectId: projectRecord.id,
      slug,
      readableId: slug,
      archetypeId: plan.archetype.id,
      archetypeLabel: plan.archetype.label,
      depth: plan.depth,
      status: plan.status,
      documentRoot: plan.documentRoot,
      intakeSummary: plan.intakeSummary,
      assumptionsJson: toJson(plan.assumptions),
      exportManifestJson: toJson(plan.exportManifest),
      recommendedNextActionsJson: toJson(plan.recommendedNextActions),
      metadataJson: toJson({ archetypeSummary: plan.archetype.summary, archetypeSignals: plan.archetype.signals, archetypeClusters: plan.archetype.clusters, recommendedDepth: plan.archetype.recommendedDepth, sourcePlanId: plan.id }),
      createdBy: "api",
      updatedBy: "api",
      sourceType: "blueprint_engine_v52",
      nodes: {
        create: plan.nodes.map((node) => ({
          projectId: projectRecord.id,
          templateId: node.id,
          kind: node.id,
          title: node.title,
          cluster: node.cluster,
          status: node.status,
          generationOrder: node.generationOrder,
          requiredDepth: node.requiredDepth,
          dependsOnJson: toJson(node.dependsOn),
          dependencyTitlesJson: toJson(node.dependencyTitles),
          blockedByJson: toJson(node.blockedBy),
          outputPath: node.outputPath,
          purpose: node.purpose,
          requiredContextJson: toJson(node.requiredContext),
          qualityChecksJson: toJson(node.qualityChecks),
          producesJson: toJson(node.produces),
          promptPreview: node.promptPreview,
          contextSelectionJson: toJson(node.contextSelection),
          createdBy: "api",
          updatedBy: "api",
          sourceType: "blueprint_engine_v52",
        })),
      },
    },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord;

  await prisma.operatingLogEntry.create({
    data: {
      projectId: projectRecord.id,
      slug: `log-${projectRecord.slug}-blueprint-plan-${Date.now().toString(36)}`,
      readableId: `log-${projectRecord.slug}-blueprint-plan-${Date.now().toString(36)}`,
      type: "blueprint_plan_created",
      title: "Blueprint plan persisted",
      summary: `${plan.totalNodes} documentation nodes planned for ${plan.archetype.label} at ${plan.depth} depth.`,
      linkedEntityIdsJson: toJson([graph.slug ?? graph.id]),
      source: "blueprint_engine_v52",
      importance: "normal",
      payloadJson: toJson({ graphId: graph.slug ?? graph.id, archetypeId: plan.archetype.id, depth: plan.depth, nodes: plan.totalNodes }),
    },
  });

  return recordToPlanDto(graph);
};

export const getLatestBlueprintPlan = async (projectIdOrSlug: string): Promise<BlueprintPlanDto | undefined> => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  return graph ? recordToPlanDto(graph) : undefined;
};

export const getBlueprintPlanById = async (projectIdOrSlug: string, graphId: string): Promise<BlueprintPlanDto | undefined> => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  return graph ? recordToPlanDto(graph) : undefined;
};

export const runBlueprintNode = async (projectIdOrSlug: string, graphId: string, nodeId: string, options: { createDocumentation?: boolean; sendToReview?: boolean } = {}) => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graphRecord = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  if (!graphRecord) return undefined;
  const plan = recordToPlanDto(graphRecord);
  const node = plan.nodes.find((candidate) => candidate.id === nodeId || candidate.id === nodeId);
  if (!node || node.status === "blocked") return undefined;
  const preview = createBlueprintNodeRunPreviewDto(plan, node);

  let documentationItemId: string | undefined;
  let reviewItemId: string | undefined;

  if (options.createDocumentation) {
    const slug = `doc-${projectRecord.slug}-${node.id}-${Date.now().toString(36)}`;
    const doc = await prisma.documentationItem.create({
      data: {
        projectId: projectRecord.id,
        slug,
        readableId: slug,
        title: node.title,
        kind: "blueprint_document",
        status: options.sendToReview ? "draft_review" : "draft",
        approvalState: ApprovalState.pending,
        content: preview.draftMarkdown,
        metadataJson: toJson({
          blueprintGraphId: graphRecord.slug ?? graphRecord.id,
          blueprintNodeId: node.id,
          outputPath: node.outputPath,
          linkedFeatureIds: [],
          primaryContextPackId: node.contextSelection.primaryContextPackId,
          selectedContextPackIds: node.contextSelection.selectedContextPackIds,
          contextSelectionSummary: node.contextSelection.decisionSummary,
          lastUpdated: new Date().toISOString(),
        }),
        trustJson: toJson({ source: "blueprint node run", confidence: preview.qualityReport.score, evidence: [], lastChecked: new Date().toISOString(), approvalState: "pending" }),
        provenanceJson: toJson({ createdFrom: "blueprint_node_run", graphId: graphRecord.slug ?? graphRecord.id, nodeId: node.id }),
        createdBy: "api",
        updatedBy: "api",
        sourceType: "blueprint_engine_v52",
      },
    });
    documentationItemId = doc.slug ?? doc.id;
  }

  if (options.sendToReview) {
    const slug = `rq-${projectRecord.slug}-blueprint-${node.id}-${Date.now().toString(36)}`;
    const review = await prisma.reviewQueueItem.create({
      data: {
        projectId: projectRecord.id,
        slug,
        readableId: slug,
        type: "documentation_update",
        title: `Review blueprint draft: ${node.title}`,
        description: preview.draftMarkdown.slice(0, 4000),
        priority: "normal",
        status: ReviewStatus.pending,
        source: "blueprint_engine_v52",
        confidence: preview.qualityReport.score,
        approvalState: ApprovalState.pending,
        evidenceStrength: EvidenceStrength.medium,
        verificationState: VerificationState.needs_evidence,
        suggestedAction: "Review, edit and accept this generated blueprint document before exporting or treating it as project truth.",
        targetEntityType: "documentation_item",
        targetEntityId: documentationItemId,
        payloadJson: toJson({ graphId: graphRecord.slug ?? graphRecord.id, nodeId: node.id, outputPath: node.outputPath, draftMarkdown: preview.draftMarkdown, qualityReport: preview.qualityReport, contextSelection: node.contextSelection }),
        provenanceJson: toJson({ createdFrom: "blueprint_node_run", graphId: graphRecord.slug ?? graphRecord.id, nodeId: node.id }),
        createdBy: "api",
        updatedBy: "api",
        sourceType: "blueprint_engine_v52",
      },
    });
    reviewItemId = review.slug ?? review.id;
  }

  const nodeRecord = (graphRecord.nodes ?? []).find((candidate) => candidate.templateId === node.id);
  if (!nodeRecord) return undefined;

  const run = await blueprintDb.blueprintNodeRun.create({
    data: {
      projectId: projectRecord.id,
      graphId: graphRecord.id,
      nodeId: nodeRecord.id,
      status: "needs_review",
      generatedBy: "deterministic",
      inputSnapshotJson: toJson(preview.inputSnapshot),
      prompt: preview.prompt,
      draftMarkdown: preview.draftMarkdown,
      qualityReportJson: toJson(preview.qualityReport),
      documentationItemId,
      reviewItemId,
      metadataJson: toJson({ outputPath: node.outputPath, contextSelection: node.contextSelection }),
      createdBy: "api",
      updatedBy: "api",
      sourceType: "blueprint_engine_v52",
    },
  }) as BlueprintNodeRunRecord;

  await blueprintDb.blueprintNode.updateMany({
    where: { graphId: graphRecord.id, templateId: node.id },
    data: { status: options.sendToReview ? "needs_review" : "pending", latestRunId: run.id, documentationItemId, reviewItemId, updatedBy: "api" },
  });

  await prisma.operatingLogEntry.create({
    data: {
      projectId: projectRecord.id,
      slug: `log-${projectRecord.slug}-blueprint-run-${Date.now().toString(36)}`,
      readableId: `log-${projectRecord.slug}-blueprint-run-${Date.now().toString(36)}`,
      type: "blueprint_node_run_created",
      title: `Blueprint draft generated: ${node.title}`,
      summary: `Generated a review-gated blueprint draft for ${node.outputPath}.`,
      linkedEntityIdsJson: toJson([graphRecord.slug ?? graphRecord.id, node.id, documentationItemId, reviewItemId].filter(Boolean)),
      source: "blueprint_engine_v52",
      importance: "normal",
      payloadJson: toJson({ graphId: graphRecord.slug ?? graphRecord.id, nodeId: node.id, documentationItemId, reviewItemId, qualityScore: preview.qualityReport.score }),
    },
  });

  return {
    ...preview,
    id: run.id,
    graphId: graphRecord.slug ?? graphRecord.id,
    documentationItemId,
    reviewItemId,
    generatedAt: run.createdAt.toISOString(),
  };
};


export const getBlueprintRepoExportBundle = async (projectIdOrSlug: string, graphId: string, options: { includeDrafts?: boolean } = {}) => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  if (!graph) return undefined;
  const plan = recordToPlanDto(graph);
  const docIds = (graph.nodes ?? []).map((node) => node.documentationItemId).filter((item): item is string => Boolean(item));
  const docs = docIds.length
    ? await prisma.documentationItem.findMany({
      where: { projectId: projectRecord.id, deletedAt: null, OR: docIds.flatMap((id) => [{ id }, { slug: id }, { readableId: id }]) },
    })
    : [];
  const draftByNodeId: Record<string, string> = {};
  for (const node of graph.nodes ?? []) {
    const doc = docs.find((candidate) => candidate.id === node.documentationItemId || candidate.slug === node.documentationItemId || candidate.readableId === node.documentationItemId);
    if (doc?.content) draftByNodeId[node.templateId] = doc.content;
  }
  const bundle = createBlueprintRepoExportBundleDto(plan, { includeDrafts: options.includeDrafts, draftByNodeId });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: projectRecord.id,
      slug: `log-${projectRecord.slug}-blueprint-export-${Date.now().toString(36)}`,
      readableId: `log-${projectRecord.slug}-blueprint-export-${Date.now().toString(36)}`,
      type: "blueprint_export_prepared",
      title: "Blueprint repo export prepared",
      summary: `${bundle.files.length} blueprint export file(s) prepared; ${bundle.skippedCount} node(s) skipped.`,
      linkedEntityIdsJson: toJson([graph.slug ?? graph.id, ...bundle.files.map((file) => file.nodeId)]),
      source: "blueprint_engine_v53",
      importance: bundle.skippedCount ? "important" : "normal",
      payloadJson: toJson({ graphId: graph.slug ?? graph.id, includeDrafts: bundle.includeDrafts, files: bundle.files.map((file) => file.path), warnings: bundle.warnings }),
    },
  });
  return bundle;
};

export const getBlueprintImpactReport = async (projectIdOrSlug: string, graphId: string, nodeId: string) => {
  const plan = await getBlueprintPlanById(projectIdOrSlug, graphId);
  if (!plan) return undefined;
  if (!plan.nodes.some((node) => node.id === nodeId)) return undefined;
  return createBlueprintImpactReportDto(plan, nodeId);
};

export const syncBlueprintReviewAction = async (projectIdOrSlug: string, reviewItemId: string, action: "accept" | "reject") => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const review = await prisma.reviewQueueItem.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }] },
  });
  if (!review || review.source !== "blueprint_engine_v52") return undefined;
  const payload = isRecord(review.payloadJson) ? review.payloadJson : {};
  const graphId = typeof payload.graphId === "string" ? payload.graphId : undefined;
  const nodeId = typeof payload.nodeId === "string" ? payload.nodeId : undefined;
  if (!graphId || !nodeId) return undefined;

  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { nodes: true },
  }) as BlueprintGraphRecord | null;
  if (!graph) return undefined;
  const node = (graph.nodes ?? []).find((candidate) => candidate.templateId === nodeId || candidate.id === nodeId);
  if (!node) return undefined;

  const nextStatus = action === "accept" ? "accepted" : "pending";
  await blueprintDb.blueprintNode.update({
    where: { id: node.id },
    data: { status: nextStatus, staleReason: action === "reject" ? "Latest generated draft was rejected in the review queue." : null, updatedBy: "review_queue_sync_v53" },
  });
  await blueprintDb.blueprintNodeRun.updateMany({
    where: { projectId: projectRecord.id, nodeId: node.id, reviewItemId: review.slug ?? review.id, deletedAt: null },
    data: { status: action === "accept" ? "accepted" : "failed", updatedBy: "review_queue_sync_v53" },
  });
  if (node.documentationItemId) {
    await prisma.documentationItem.updateMany({
      where: { projectId: projectRecord.id, OR: [{ id: node.documentationItemId }, { slug: node.documentationItemId }, { readableId: node.documentationItemId }] },
      data: { status: action === "accept" ? "accepted" : "draft_rejected", approvalState: action === "accept" ? ApprovalState.approved : ApprovalState.rejected, updatedBy: "review_queue_sync_v53" },
    });
  }

  let staleNodeIds: string[] = [];
  if (action === "accept") {
    const plan = recordToPlanDto(graph);
    const impact = createBlueprintImpactReportDto(plan, node.templateId);
    staleNodeIds = impact.downstreamNodeIds;
    if (staleNodeIds.length) {
      await blueprintDb.blueprintNode.updateMany({
        where: { graphId: graph.id, templateId: { in: staleNodeIds }, status: { in: ["accepted", "needs_review", "pending", "ready"] } },
        data: { status: "stale", staleReason: `${node.title} was accepted and may affect this downstream document.`, updatedBy: "staleness_engine_v53" },
      });
      await blueprintDb.blueprintGraph.update({ where: { id: graph.id }, data: { status: "partially_stale", updatedBy: "staleness_engine_v53" } });
    }
  }

  await prisma.operatingLogEntry.create({
    data: {
      projectId: projectRecord.id,
      slug: `log-${projectRecord.slug}-blueprint-review-sync-${Date.now().toString(36)}`,
      readableId: `log-${projectRecord.slug}-blueprint-review-sync-${Date.now().toString(36)}`,
      type: "blueprint_review_sync",
      title: action === "accept" ? `Blueprint document accepted: ${node.title}` : `Blueprint draft rejected: ${node.title}`,
      summary: action === "accept" ? `Accepted review item updated the blueprint node and marked ${staleNodeIds.length} downstream node(s) stale.` : "Rejected review item returned the blueprint node to pending.",
      linkedEntityIdsJson: toJson([graph.slug ?? graph.id, node.templateId, review.slug ?? review.id, ...staleNodeIds]),
      source: "blueprint_engine_v53",
      importance: staleNodeIds.length ? "important" : "normal",
      payloadJson: toJson({ graphId: graph.slug ?? graph.id, nodeId: node.templateId, reviewItemId: review.slug ?? review.id, action, staleNodeIds }),
    },
  });

  return { graphId: graph.slug ?? graph.id, nodeId: node.templateId, action, staleNodeIds };
};


export const regenerateBlueprintNode = async (
  projectIdOrSlug: string,
  graphId: string,
  nodeId: string,
  options: { createDocumentation?: boolean; sendToReview?: boolean } = {},
) => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  if (!graph) return undefined;

  const node = (graph.nodes ?? []).find((candidate) => candidate.templateId === nodeId || candidate.id === nodeId);
  if (!node) return undefined;
  const run = await runBlueprintNode(projectIdOrSlug, graph.slug ?? graph.id, node.templateId, {
    createDocumentation: options.createDocumentation ?? true,
    sendToReview: options.sendToReview ?? true,
  });
  if (!run) return undefined;

  await prisma.operatingLogEntry.create({
    data: {
      projectId: projectRecord.id,
      slug: `log-${projectRecord.slug}-blueprint-node-regenerate-${Date.now().toString(36)}`,
      readableId: `log-${projectRecord.slug}-blueprint-node-regenerate-${Date.now().toString(36)}`,
      type: "blueprint_node_regenerated",
      title: `Blueprint node regenerated: ${node.title}`,
      summary: `Regenerated ${node.title} into a review-gated draft for ${node.outputPath}.`,
      linkedEntityIdsJson: toJson([graph.slug ?? graph.id, node.templateId, run.reviewItemId, run.documentationItemId].filter(Boolean)),
      source: "blueprint_engine_v55",
      importance: node.status === "stale" ? "important" : "normal",
      payloadJson: toJson({ graphId: graph.slug ?? graph.id, nodeId: node.templateId, previousStatus: node.status, runId: run.id, reviewItemId: run.reviewItemId, documentationItemId: run.documentationItemId }),
    },
  });

  return {
    graphId: graph.slug ?? graph.id,
    nodeId: node.templateId,
    previousStatus: node.status,
    run,
    message: `Blueprint node '${node.title}' regenerated and sent through review gates.`,
  };
};


export const regenerateStaleBlueprintNodes = async (
  projectIdOrSlug: string,
  graphId: string,
  options: { limit?: number; createDocumentation?: boolean; sendToReview?: boolean } = {},
) => {
  const projectRecord = await findProjectRecord(projectIdOrSlug);
  if (!projectRecord) return undefined;
  const graph = await blueprintDb.blueprintGraph.findFirst({
    where: { projectId: projectRecord.id, deletedAt: null, OR: [{ id: graphId }, { slug: graphId }, { readableId: graphId }] },
    include: { project: { select: { slug: true } }, nodes: true },
  }) as BlueprintGraphRecord | null;
  if (!graph) return undefined;

  const staleNodes = (graph.nodes ?? [])
    .filter((node) => node.status === "stale")
    .sort((left, right) => left.generationOrder - right.generationOrder)
    .slice(0, Math.max(1, options.limit ?? 10));

  const runs = [];
  for (const node of staleNodes) {
    const run = await runBlueprintNode(projectIdOrSlug, graph.slug ?? graph.id, node.templateId, {
      createDocumentation: options.createDocumentation ?? true,
      sendToReview: options.sendToReview ?? true,
    });
    if (run) runs.push(run);
  }

  if (runs.length) {
    await blueprintDb.blueprintGraph.update({
      where: { id: graph.id },
      data: { status: "running", updatedBy: "api" },
    });
    await prisma.operatingLogEntry.create({
      data: {
        projectId: projectRecord.id,
        slug: `log-${projectRecord.slug}-blueprint-regenerate-${Date.now().toString(36)}`,
        readableId: `log-${projectRecord.slug}-blueprint-regenerate-${Date.now().toString(36)}`,
        type: "blueprint_stale_nodes_regenerated",
        title: "Blueprint stale nodes regenerated",
        summary: `${runs.length} stale blueprint node(s) were regenerated into review-gated drafts.`,
        linkedEntityIdsJson: toJson([graph.slug ?? graph.id, ...runs.map((run) => run.nodeId)]),
        source: "blueprint_engine_v54",
        importance: "important",
        payloadJson: toJson({ graphId: graph.slug ?? graph.id, regeneratedNodeIds: runs.map((run) => run.nodeId), remainingStaleCount: Math.max(0, staleNodes.length - runs.length) }),
      },
    });
  }

  return {
    graphId: graph.slug ?? graph.id,
    regeneratedCount: runs.length,
    regeneratedNodeIds: runs.map((run) => run.nodeId),
    createdReviewItemIds: runs.map((run) => run.reviewItemId).filter(Boolean),
    createdDocumentationItemIds: runs.map((run) => run.documentationItemId).filter(Boolean),
    skippedCount: Math.max(0, staleNodes.length - runs.length),
    message: runs.length
      ? `${runs.length} stale blueprint node(s) regenerated and sent through review gates.`
      : "No stale blueprint nodes were available for regeneration.",
  };
};
