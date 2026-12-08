import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { normalizeAutonomyState, type AutonomyRoadmapItem } from "../repositories/autonomyRepository.js";
import { reviewRequiresHumanAttention } from "../repositories/reviewAttentionPolicy.js";

export type WorkGraphScope = "required" | "committed" | "stretch" | "future";
export type WorkGraphEligibility = "ready" | "waiting" | "needs_user" | "running" | "blocked" | "done" | "superseded";

export type WorkGraphNodeView = {
  id: string;
  projectId: string;
  stableKey: string;
  source: string;
  sourceId: string;
  type: string;
  title: string;
  canonicalLifecycle: string;
  domainLifecycle: string;
  scope: WorkGraphScope;
  priority: number;
  phase?: string;
  risk: string;
  blockingStatus: string;
  executionEligibility: WorkGraphEligibility;
  blockReason?: string;
  owner?: string;
  leaseExpiresAt?: string;
  attemptCount: number;
  consecutiveFailureCount: number;
  lastMeaningfulProgressAt?: string;
  completedAt?: string;
  dependencies: Array<{ id: string; nodeId: string; dependsOnNodeId: string; dependencyType: string }>;
  dependents: string[];
  completionEvidence: Array<{ kind: string; referenceType: string; referenceId: string; status: string; summary: string; verifiedAt?: string }>;
  metadata?: Record<string, unknown>;
  supersededById?: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkGraphSnapshot = {
  generatedAt: string;
  nodes: WorkGraphNodeView[];
  ready: WorkGraphNodeView[];
  blockers: Array<WorkGraphNodeView & { blockedBy: string[] }>;
  parallelGroups: string[][];
  counts: {
    total: number;
    ready: number;
    running: number;
    waiting: number;
    needsUser: number;
    blocked: number;
    done: number;
    future: number;
  };
};

type Projection = {
  stableKey: string;
  source: string;
  sourceId: string;
  type: string;
  title: string;
  canonicalLifecycle: string;
  domainLifecycle: string;
  scope: WorkGraphScope;
  priority: number;
  phase?: string;
  risk: string;
  blockingStatus: string;
  executionEligibility: WorkGraphEligibility;
  blockReason?: string;
  metadataJson?: Prisma.InputJsonValue;
  completionEvidenceJson?: Prisma.InputJsonValue;
  supersededByStableKey?: string;
};

type WorkGraphNodeRecord = Prisma.WorkGraphNodeGetPayload<{ include: { dependencies: true; dependents: true; evidence: true } }>;

const asRecord = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const asString = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const asArray = (value: unknown) => Array.isArray(value) ? value : [];
const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const dateString = (value: Date | null | undefined) => value?.toISOString();
const sourceTypeForItem = (item: AutonomyRoadmapItem) => item.source === "user_assignment" ? "feature" : item.source === "brainstorm" ? "brainstorm" : item.source === "finding" || item.source === "remediation" ? "remediation" : item.source === "release" ? "release" : item.source === "bug" ? "bug" : "feature";
const priorityForSeverity = (severity: string) => severity === "critical" ? 100 : severity === "warning" ? 75 : 45;

const autonomyProjection = (projectId: string, autonomy: unknown): { rows: Projection[]; dependencies: Array<{ nodeKey: string; dependencyKey: string; type: string }> } => {
  const state = normalizeAutonomyState(autonomy);
  const itemStatus = new Map((state.roadmap?.phases ?? []).flatMap((phase) => phase.items.map((item) => [item.id, item.status] as const)));
  const rows: Projection[] = [];
  const dependencies: Array<{ nodeKey: string; dependencyKey: string; type: string }> = [];
  for (const phase of state.roadmap?.phases ?? []) {
    for (const item of phase.items) {
      const scope = item.scope ?? "committed";
      const dependencyIds = item.dependsOn ?? [];
      const unresolvedDependencies = dependencyIds.filter((dependencyId) => itemStatus.get(dependencyId) !== "completed");
      const completed = item.status === "completed";
      const superseded = Boolean(item.supersededBy);
      const running = item.status === "in_progress";
      const blocked = item.status === "blocked";
      const waitingExternal = Boolean(item.waitingExternal);
      const eligibility: WorkGraphEligibility = superseded ? "superseded" : completed ? "done" : running ? "running" : scope === "future" || scope === "stretch" ? "blocked" : blocked ? "blocked" : waitingExternal || unresolvedDependencies.length ? "waiting" : "ready";
      rows.push({
        stableKey: `autonomy:${item.id}`,
        source: "autonomy",
        sourceId: item.id,
        type: sourceTypeForItem(item),
        title: item.title,
        canonicalLifecycle: superseded ? "superseded" : completed ? "done" : running ? "running" : blocked ? "recovering" : waitingExternal || unresolvedDependencies.length ? "waiting" : "ready",
        domainLifecycle: item.status,
        scope,
        priority: item.priority ?? (item.source === "user_assignment" ? 90 : 50),
        phase: phase.title,
        risk: item.risk ?? "normal",
        blockingStatus: superseded ? "closed" : unresolvedDependencies.length ? "dependency" : waitingExternal ? "external" : blocked ? "blocked" : "open",
        executionEligibility: eligibility,
        ...(item.lastError ? { blockReason: item.lastError } : waitingExternal ? { blockReason: "An external dependency is unavailable; ProjectBrain will reconsider this work when it recovers." } : {}),
        metadataJson: json({ instruction: item.instruction, attempts: item.attempts, deliveryId: item.deliveryId, touchedPaths: item.touchedPaths, domain: item.domain, releaseBlocking: item.releaseBlocking, waitingExternal: item.waitingExternal, supersededBy: item.supersededBy }),
        ...(item.supersededBy ? { supersededByStableKey: `delivery:${item.supersededBy}` } : {}),
        ...(item.completionEvidence?.length ? { completionEvidenceJson: json(item.completionEvidence.map((referenceId) => ({ kind: "completion", referenceType: "autonomy", referenceId }))) } : {}),
      });
      for (const dependencyId of dependencyIds) dependencies.push({ nodeKey: `autonomy:${item.id}`, dependencyKey: `autonomy:${dependencyId}`, type: "blocks" });
    }
  }
  return { rows, dependencies };
};

const deliveryProjection = (project: { deliveryPlans: Array<{ id: string; title: string; status: string; priority: string; initiativeId: string | null; problem: string; desiredOutcome: string; updatedAt: Date; runs: Array<{ mergeCommitSha: string | null; verifiedAt: Date | null; completedAt: Date | null; changes?: Array<{ path: string }> }> }> }) => project.deliveryPlans.map((delivery): Projection => {
  const done = ["merged", "verified", "released"].includes(delivery.status);
  const superseded = delivery.status === "superseded";
  const attention = delivery.status === "awaiting_approval";
  const active = ["executing", "validating", "pull_request_open"].includes(delivery.status);
  const failed = ["failed", "blocked", "cancelled"].includes(delivery.status);
  const hasMergeEvidence = delivery.runs.some((run) => Boolean(run.mergeCommitSha));
  return {
    stableKey: `delivery:${delivery.id}`,
    source: "delivery",
    sourceId: delivery.id,
    type: "delivery",
    title: delivery.title,
    canonicalLifecycle: superseded ? "superseded" : done ? "done" : attention ? "needs_user" : active ? "running" : failed ? "recovering" : "ready",
    domainLifecycle: delivery.status,
    scope: "committed",
    priority: delivery.priority === "critical" ? 100 : delivery.priority === "high" ? 80 : 55,
    risk: delivery.priority === "critical" ? "critical" : "normal",
    blockingStatus: superseded ? "closed" : attention ? "approval" : failed ? "blocked" : "open",
    executionEligibility: superseded ? "superseded" : done ? "done" : attention ? "needs_user" : active ? "running" : failed ? "blocked" : "ready",
    ...(failed ? { blockReason: `Delivery is ${delivery.status}.` } : {}),
    metadataJson: json({ problem: delivery.problem, desiredOutcome: delivery.desiredOutcome, initiativeId: delivery.initiativeId, touchedPaths: delivery.runs.flatMap((run) => run.changes?.map((change) => change.path) ?? []), updatedAt: delivery.updatedAt.toISOString() }),
    ...(hasMergeEvidence ? { completionEvidenceJson: json(delivery.runs.filter((run) => run.mergeCommitSha).map((run) => ({ kind: "merge", referenceType: "delivery_run", referenceId: run.mergeCommitSha, verifiedAt: dateString(run.verifiedAt) }))) } : {}),
  };
});

const findingProjection = (project: { repositoryFindings: Array<{ id: string; title: string; severity: string; status: string; confidence: number; riskScore: number; updatedAt: Date; resolvedAt: Date | null; investigations: Array<{ deliveryPlanId: string | null }> }> }) => project.repositoryFindings.map((finding): Projection => {
  const done = finding.status === "resolved";
  const suppressed = finding.status === "suppressed";
  const active = !done && !suppressed;
  const linkedDeliveryId = finding.investigations.find((investigation) => investigation.deliveryPlanId)?.deliveryPlanId;
  return {
    stableKey: `finding:${finding.id}`,
    source: "finding",
    sourceId: finding.id,
    type: "remediation",
    title: finding.title,
    canonicalLifecycle: done ? "done" : active ? "ready" : "failed",
    domainLifecycle: finding.status,
    scope: active ? "required" : "committed",
    priority: Math.max(priorityForSeverity(finding.severity), Math.min(100, finding.riskScore)),
    risk: finding.severity,
    blockingStatus: finding.severity === "critical" && active ? "release" : active ? "open" : "closed",
    executionEligibility: done ? "done" : suppressed ? "blocked" : "ready",
    ...(suppressed ? { blockReason: "Finding is suppressed by policy." } : {}),
    metadataJson: json({ confidence: finding.confidence, riskScore: finding.riskScore, linkedDeliveryId, updatedAt: finding.updatedAt.toISOString() }),
    ...(finding.resolvedAt ? { completionEvidenceJson: json([{ kind: "resolved", referenceType: "repository_finding", referenceId: finding.id, verifiedAt: finding.resolvedAt.toISOString() }]) } : {}),
  };
});

const initiativeProjection = (project: { initiatives: Array<{ id: string; title: string; status: string; priority: string; intent: string; approvalState: string }> }) => project.initiatives.map((initiative): Projection => {
  const done = ["completed", "delivered", "verified"].includes(initiative.status);
  const attention = initiative.approvalState === "pending" && ["proposed", "draft"].includes(initiative.status);
  return {
    stableKey: `initiative:${initiative.id}`,
    source: "roadmap",
    sourceId: initiative.id,
    type: "roadmap",
    title: initiative.title,
    canonicalLifecycle: done ? "done" : attention ? "needs_user" : "ready",
    domainLifecycle: initiative.status,
    scope: attention ? "future" : "committed",
    priority: initiative.priority === "critical" ? 100 : initiative.priority === "high" ? 80 : 50,
    risk: "normal",
    blockingStatus: attention ? "approval" : "open",
    executionEligibility: done ? "done" : attention ? "needs_user" : "ready",
    ...(attention ? { blockReason: "Roadmap initiative awaits an explicit decision." } : {}),
    metadataJson: json({ intent: initiative.intent, approvalState: initiative.approvalState }),
  };
});

const featureProjection = (project: { features: Array<{ id: string; name: string; description: string; status: string; lifecycle: string; approvalState: string; confidence: number; health: number; verificationState: string | null; verifiedAt: Date | null; updatedAt: Date; featureGroupId: string }> }) => project.features.filter((feature) => feature.lifecycle !== "archived").map((feature): Projection => {
  const done = feature.status === "done" || ["verified", "production_proven", "deprecated"].includes(feature.lifecycle);
  const attention = !done && feature.lifecycle === "planned" && feature.approvalState === "pending";
  const future = !done && feature.lifecycle === "feature_candidate";
  return {
    stableKey: `feature:${feature.id}`,
    source: "feature",
    sourceId: feature.id,
    type: "feature",
    title: feature.name,
    canonicalLifecycle: done ? "done" : attention ? "needs_user" : "ready",
    domainLifecycle: `${feature.status}:${feature.lifecycle}`,
    scope: future ? "future" : "committed",
    priority: feature.lifecycle === "active" ? 65 : feature.lifecycle === "planned" ? 55 : 40,
    risk: feature.health < 40 ? "high" : "normal",
    blockingStatus: attention ? "human" : done ? "closed" : "open",
    executionEligibility: done ? "done" : attention ? "needs_user" : future ? "blocked" : "ready",
    ...(attention ? { blockReason: "Feature is planned but awaits an explicit approval." } : future ? { blockReason: "Feature candidate remains Future until explicitly promoted or committed." } : {}),
    metadataJson: json({ description: feature.description, featureGroupId: feature.featureGroupId, confidence: feature.confidence, health: feature.health, verificationState: feature.verificationState, verifiedAt: dateString(feature.verifiedAt) }),
  };
});

const brainstormProjection = (project: { brainstormSessions: Array<{ id: string; title: string; prompt: string; status: string; nextActionsJson: Prisma.JsonValue; updatedAt: Date }> }) => project.brainstormSessions.filter((session) => !["archived", "failed"].includes(session.status)).map((session): Projection => ({
  stableKey: `brainstorm:${session.id}`,
  source: "brainstorm",
  sourceId: session.id,
  type: "brainstorm",
  title: session.title,
  canonicalLifecycle: "ready",
  domainLifecycle: session.status,
  scope: "future",
  priority: 20,
  phase: "Brainstorm",
  risk: "normal",
  blockingStatus: "scope",
  executionEligibility: "blocked",
  blockReason: "Brainstorm suggestions stay Future until a valid promotion or committed requirement exists.",
  metadataJson: json({ prompt: session.prompt, nextActions: asArray(session.nextActionsJson) }),
}));

const reviewProjection = (project: { reviewQueueItems: Array<{ id: string; title: string; description: string; status: "pending" | "accepted" | "rejected" | "merged" | "converted"; priority: string; type: string; source: string; sourceType: string; createdBy: string }> }) => project.reviewQueueItems.filter((item) => reviewRequiresHumanAttention(item)).map((item): Projection => ({
  stableKey: `attention:${item.id}`,
  source: "attention",
  sourceId: item.id,
  type: item.type || "decision",
  title: item.title,
  canonicalLifecycle: "needs_user",
  domainLifecycle: item.status,
  scope: "required",
  priority: item.priority === "critical" ? 100 : item.priority === "high" ? 80 : 65,
  risk: item.priority === "critical" ? "critical" : "normal",
  blockingStatus: "human",
  executionEligibility: "needs_user",
  blockReason: item.description,
  metadataJson: json({ source: "review_queue" }),
}));

type WorkGraphClient = Prisma.TransactionClient | typeof prisma;

const resolveProjectId = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] },
    select: { id: true },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  return project.id;
};

const findProject = async (projectIdOrSlug: string, client: WorkGraphClient = prisma) => {
  const project = await client.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] },
    select: {
      id: true,
      slug: true,
      workspaceState: { select: { notesJson: true } },
      deliveryPlans: { select: { id: true, title: true, status: true, priority: true, initiativeId: true, problem: true, desiredOutcome: true, updatedAt: true, runs: { select: { mergeCommitSha: true, verifiedAt: true, completedAt: true, changes: { select: { path: true } } } } } },
      repositoryFindings: { select: { id: true, title: true, severity: true, status: true, confidence: true, riskScore: true, updatedAt: true, resolvedAt: true, investigations: { select: { deliveryPlanId: true } } } },
      initiatives: { select: { id: true, title: true, status: true, priority: true, intent: true, approvalState: true } },
      reviewQueueItems: { select: { id: true, title: true, description: true, status: true, priority: true, type: true, source: true, sourceType: true, createdBy: true } },
      features: { where: { deletedAt: null }, select: { id: true, name: true, description: true, status: true, lifecycle: true, approvalState: true, confidence: true, health: true, verificationState: true, verifiedAt: true, updatedAt: true, featureGroupId: true } },
      brainstormSessions: { where: { deletedAt: null }, select: { id: true, title: true, prompt: true, status: true, nextActionsJson: true, updatedAt: true } },
    },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  return project;
};

const upsertProjection = async (client: Prisma.TransactionClient, projectId: string, projection: Projection, now: Date) => {
  const { supersededByStableKey: _supersededByStableKey, ...persistedProjection } = projection;
  const existing = await client.workGraphNode.findUnique({ where: { projectId_stableKey: { projectId, stableKey: projection.stableKey } }, select: { owner: true, leaseExpiresAt: true, executionEligibility: true, completedAt: true, domainLifecycle: true, scope: true } });
  const hasLiveLease = Boolean(existing?.owner && existing.leaseExpiresAt && existing.leaseExpiresAt.getTime() > now.getTime() && existing.executionEligibility === "running");
  // A completed graph node is durable evidence, but it must not hide an
  // authoritative source reopening the work. Preserve completion only while
  // the source lifecycle still describes the same completed reality.
  const hasDurableCompletion = existing?.executionEligibility === "done"
    && Boolean(existing.completedAt)
    && existing.domainLifecycle === projection.domainLifecycle
    && projection.executionEligibility !== "superseded";
  // A graph claim/reclaim is operational state that may briefly lead the
  // source record. Keep that state while the source lifecycle itself has not
  // changed; a source lifecycle change remains authoritative and can reset it.
  const sameActiveFamily = Boolean(existing)
    && existing?.domainLifecycle === projection.domainLifecycle
    && existing?.scope === projection.scope
    && ["ready", "running"].includes(existing?.executionEligibility ?? "")
    && ["ready", "running"].includes(projection.executionEligibility);
  const preserveOperationalState = hasLiveLease || hasDurableCompletion || sameActiveFamily;
  return client.workGraphNode.upsert({
    where: { projectId_stableKey: { projectId, stableKey: projection.stableKey } },
    create: { projectId, ...persistedProjection, ...(persistedProjection.metadataJson ? { metadataJson: persistedProjection.metadataJson } : {}), ...(persistedProjection.completionEvidenceJson ? { completionEvidenceJson: persistedProjection.completionEvidenceJson } : {}), ...(persistedProjection.executionEligibility === "done" ? { completedAt: new Date() } : {}) },
    update: { source: persistedProjection.source, sourceId: persistedProjection.sourceId, type: persistedProjection.type, title: persistedProjection.title, domainLifecycle: persistedProjection.domainLifecycle, priority: persistedProjection.priority, phase: persistedProjection.phase ?? null, risk: persistedProjection.risk, ...(preserveOperationalState ? { scope: persistedProjection.scope } : { canonicalLifecycle: persistedProjection.canonicalLifecycle, scope: persistedProjection.scope, blockingStatus: persistedProjection.blockingStatus, executionEligibility: persistedProjection.executionEligibility, blockReason: persistedProjection.blockReason ?? null }), ...(persistedProjection.metadataJson ? { metadataJson: persistedProjection.metadataJson } : {}), ...(persistedProjection.completionEvidenceJson ? { completionEvidenceJson: persistedProjection.completionEvidenceJson } : {}), ...(persistedProjection.executionEligibility === "done" && !existing?.completedAt ? { completedAt: new Date() } : {}) },
  });
};

const lockWorkGraphProject = async (transaction: Prisma.TransactionClient, projectId: string) => {
  // This still serializes work-graph writers while remaining compatible with
  // the KEY SHARE lock that the existing node-first completion path takes
  // when it inserts audit and evidence rows referencing the Project.
  const locked = await transaction.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Project" WHERE "id" = ${projectId} AND "deletedAt" IS NULL FOR NO KEY UPDATE`;
  if (locked.length !== 1) throw new Error("PROJECT_NOT_FOUND");
};

const reconcileProjectWorkGraph = async (transaction: Prisma.TransactionClient, project: Awaited<ReturnType<typeof findProject>>, actor: string, now: Date, options: { audit?: boolean } = {}) => {
  const autonomy = asRecord(asRecord(project.workspaceState?.notesJson).autonomy);
  const autonomyRows = autonomyProjection(project.id, autonomy);
  const projections = [...autonomyRows.rows, ...deliveryProjection(project), ...findingProjection(project), ...initiativeProjection(project), ...reviewProjection(project), ...featureProjection(project), ...brainstormProjection(project)];
  const projectionKeys = new Set(projections.map((projection) => projection.stableKey));
  const nodes = new Map<string, { id: string; stableKey: string }>();
  for (const projection of projections) {
    const node = await upsertProjection(transaction, project.id, projection, now);
    nodes.set(projection.stableKey, node);
  }
  for (const projection of projections) {
    if (!projection.supersededByStableKey) continue;
    const node = nodes.get(projection.stableKey);
    const replacement = nodes.get(projection.supersededByStableKey) ?? nodes.get(`autonomy:${projection.supersededByStableKey.replace(/^delivery:/, "")}`);
    if (node && replacement && node.id !== replacement.id) await transaction.workGraphNode.update({ where: { id: node.id }, data: { supersededById: replacement.id } });
  }
  const staleNodes = await transaction.workGraphNode.findMany({ where: { projectId: project.id }, select: { id: true, stableKey: true, title: true, executionEligibility: true } });
  for (const stale of staleNodes) {
    if (projectionKeys.has(stale.stableKey) || ["done", "superseded"].includes(stale.executionEligibility)) continue;
    await transaction.workGraphNode.update({ where: { id: stale.id }, data: { owner: null, leaseToken: null, leaseExpiresAt: null, executionEligibility: "superseded", canonicalLifecycle: "superseded", blockingStatus: "closed", blockReason: "The authoritative source no longer exposes this work item; retained history is preserved as superseded." } });
    await transaction.workGraphAuditEvent.create({ data: { projectId: project.id, nodeId: stale.id, eventType: "work.superseded", actor, summary: `Superseded stale work '${stale.title}'.`, payloadJson: json({ stableKey: stale.stableKey }) } });
  }
  const dependencyPairs = [...autonomyRows.dependencies];
  for (const delivery of project.deliveryPlans) if (delivery.initiativeId) dependencyPairs.push({ nodeKey: `delivery:${delivery.id}`, dependencyKey: `initiative:${delivery.initiativeId}`, type: "context" });
  for (const finding of project.repositoryFindings) {
    const investigation = finding.investigations.find((candidate) => candidate.deliveryPlanId);
    if (investigation?.deliveryPlanId) dependencyPairs.push({ nodeKey: `finding:${finding.id}`, dependencyKey: `delivery:${investigation.deliveryPlanId}`, type: "remediation" });
  }
  const liveLeaseNodes = await transaction.workGraphNode.findMany({
    where: { projectId: project.id, executionEligibility: "running", owner: { not: null }, leaseExpiresAt: { gt: now } },
    select: { id: true },
  });
  const liveLeaseNodeIds = new Set(liveLeaseNodes.map((node) => node.id));
  // Rebuild only derived edges. Explicit human dependency edits are durable
  // graph data and must survive every reconciliation pass. A running lease
  // keeps the dependency set it was claimed against until the lease expires.
  await transaction.workGraphDependency.deleteMany({ where: { projectId: project.id, createdBy: "autonomy-sync", ...(liveLeaseNodeIds.size ? { nodeId: { notIn: [...liveLeaseNodeIds] } } : {}) } });
  const derivedEdges: Prisma.WorkGraphDependencyCreateManyInput[] = [];
  for (const pair of dependencyPairs) {
    const node = nodes.get(pair.nodeKey);
    const dependency = nodes.get(pair.dependencyKey);
    if (!node || !dependency || node.id === dependency.id || liveLeaseNodeIds.has(node.id)) continue;
    derivedEdges.push({ projectId: project.id, nodeId: node.id, dependsOnNodeId: dependency.id, dependencyType: pair.type, createdBy: "autonomy-sync" });
  }
  if (derivedEdges.length) await transaction.workGraphDependency.createMany({ data: derivedEdges, skipDuplicates: true });
  if (options.audit) await transaction.workGraphAuditEvent.create({ data: { projectId: project.id, eventType: "graph.reconciled", actor, summary: `Reconciled ${projections.length} cross-domain work node(s).`, payloadJson: json({ nodeCount: projections.length, dependencyCount: dependencyPairs.length }) } });
  return project.id;
};

// Read paths (work graph, ready, blockers, attention, completion) used to run a
// full locking reconcile with one upsert per node on every GET. Reconcile is
// idempotent for unchanged sources, so reads skip it while the projected source
// fingerprint is unchanged and the last sync is recent. Claims and mutations
// still reconcile unconditionally inside their own transaction.
const READ_SYNC_MAX_AGE_MS = 60_000;
// validUntil also ends the skip window when a lease that was live at sync time
// expires, because reconcile then rebuilds that node's derived dependencies.
const readSyncState = new Map<string, { fingerprint: string; syncedAt: number; validUntil: number }>();
const invalidateReadSync = (projectId: string) => { readSyncState.delete(projectId); };

const projectionFingerprint = (project: Awaited<ReturnType<typeof findProject>>) => {
  const autonomyRows = autonomyProjection(project.id, asRecord(asRecord(project.workspaceState?.notesJson).autonomy));
  const projections = [...autonomyRows.rows, ...deliveryProjection(project), ...findingProjection(project), ...initiativeProjection(project), ...reviewProjection(project), ...featureProjection(project), ...brainstormProjection(project)];
  return createHash("sha256").update(JSON.stringify([projections, autonomyRows.dependencies, project.deliveryPlans.map((delivery) => delivery.initiativeId), project.repositoryFindings.map((finding) => finding.investigations)])).digest("hex");
};

export const resetWorkGraphReadSyncState = () => readSyncState.clear();

export const syncProjectWorkGraph = async (projectIdOrSlug: string, actor = "system", options: { audit?: boolean } = {}) => {
  const projectId = await resolveProjectId(projectIdOrSlug);
  return prisma.$transaction(async (transaction) => {
    await lockWorkGraphProject(transaction, projectId);
    const now = new Date();
    const currentProject = await findProject(projectId, transaction);
    const result = await reconcileProjectWorkGraph(transaction, currentProject, actor, now, options);
    const nextLeaseExpiry = await transaction.workGraphNode.findFirst({
      where: { projectId, executionEligibility: "running", owner: { not: null }, leaseExpiresAt: { gt: now } },
      orderBy: { leaseExpiresAt: "asc" },
      select: { leaseExpiresAt: true },
    });
    readSyncState.set(projectId, {
      fingerprint: projectionFingerprint(currentProject),
      syncedAt: now.getTime(),
      validUntil: Math.min(now.getTime() + READ_SYNC_MAX_AGE_MS, nextLeaseExpiry?.leaseExpiresAt?.getTime() ?? Number.POSITIVE_INFINITY),
    });
    return result;
  });
};

const syncProjectWorkGraphForRead = async (projectIdOrSlug: string) => {
  const projectId = await resolveProjectId(projectIdOrSlug);
  const previous = readSyncState.get(projectId);
  if (previous && Date.now() < previous.validUntil) {
    const [project, expiredLeases] = await Promise.all([
      findProject(projectId),
      // A lease that expired (by time or by an external write) changes which
      // derived edges reconcile keeps, so it always forces a real sync.
      prisma.workGraphNode.count({ where: { projectId, executionEligibility: "running", owner: { not: null }, leaseExpiresAt: { lte: new Date() } } }),
    ]);
    if (!expiredLeases && projectionFingerprint(project) === previous.fingerprint) return projectId;
  }
  return syncProjectWorkGraph(projectId);
};

const nodeView = (node: WorkGraphNodeRecord): WorkGraphNodeView => ({
  id: node.id,
  projectId: node.projectId,
  stableKey: node.stableKey,
  source: node.source,
  sourceId: node.sourceId,
  type: node.type,
  title: node.title,
  canonicalLifecycle: node.canonicalLifecycle,
  domainLifecycle: node.domainLifecycle,
  scope: (["required", "committed", "stretch", "future"].includes(node.scope) ? node.scope : "committed") as WorkGraphScope,
  priority: node.priority,
  ...(node.phase ? { phase: node.phase } : {}),
  risk: node.risk,
  blockingStatus: node.blockingStatus,
  executionEligibility: node.executionEligibility as WorkGraphEligibility,
  ...(node.blockReason ? { blockReason: node.blockReason } : {}),
  ...(node.owner ? { owner: node.owner } : {}),
  ...(node.leaseExpiresAt ? { leaseExpiresAt: node.leaseExpiresAt.toISOString() } : {}),
  attemptCount: node.attemptCount,
  consecutiveFailureCount: node.consecutiveFailureCount,
  ...(node.lastMeaningfulProgressAt ? { lastMeaningfulProgressAt: node.lastMeaningfulProgressAt.toISOString() } : {}),
  ...(node.completedAt ? { completedAt: node.completedAt.toISOString() } : {}),
  dependencies: node.dependencies.map((edge) => ({ id: edge.id, nodeId: edge.nodeId, dependsOnNodeId: edge.dependsOnNodeId, dependencyType: edge.dependencyType })),
  dependents: node.dependents.map((edge) => edge.nodeId),
  completionEvidence: (() => {
    const relationEvidence = node.evidence.map((evidence) => ({ kind: evidence.kind, referenceType: evidence.referenceType, referenceId: evidence.referenceId, status: evidence.status, summary: evidence.summary, ...(evidence.verifiedAt ? { verifiedAt: evidence.verifiedAt.toISOString() } : {}) }));
    const projectedEvidence = asArray(node.completionEvidenceJson).flatMap((value) => {
      const row = asRecord(value);
      const kind = asString(row.kind);
      const referenceType = asString(row.referenceType);
      const referenceId = asString(row.referenceId);
      if (!kind || !referenceType || !referenceId) return [];
      return [{ kind, referenceType, referenceId, status: asString(row.status, "observed"), summary: asString(row.summary, "Completion evidence recorded by the authoritative source."), ...(asString(row.verifiedAt) ? { verifiedAt: asString(row.verifiedAt) } : {}) }];
    });
    return Array.from(new Map([...relationEvidence, ...projectedEvidence].map((evidence) => [`${evidence.kind}:${evidence.referenceType}:${evidence.referenceId}`, evidence])).values());
  })(),
  ...(node.metadataJson && typeof node.metadataJson === "object" && !Array.isArray(node.metadataJson) ? { metadata: node.metadataJson as Record<string, unknown> } : {}),
  ...(node.supersededById ? { supersededById: node.supersededById } : {}),
  createdAt: node.createdAt.toISOString(),
  updatedAt: node.updatedAt.toISOString(),
});

const loadNodes = async (projectId: string) => prisma.workGraphNode.findMany({ where: { projectId }, include: { dependencies: true, dependents: true, evidence: true }, orderBy: [{ executionEligibility: "asc" }, { priority: "desc" }, { updatedAt: "desc" }] });

const deriveNodes = (rawNodes: WorkGraphNodeView[], now = new Date()) => {
  const rawById = new Map(rawNodes.map((node) => [node.id, node]));
  return rawNodes.map((node) => {
  const leaseExpired = node.executionEligibility === "running" && (!node.leaseExpiresAt || Date.parse(node.leaseExpiresAt) <= now.getTime());
  const { owner: _owner, leaseExpiresAt: _leaseExpiresAt, ...expiredNode } = node;
  const candidate = leaseExpired
    ? { ...expiredNode, executionEligibility: "ready" as const, canonicalLifecycle: "ready", blockReason: "Previous lease expired; work can be safely reclaimed." }
    : node;
  if (candidate.executionEligibility === "done" || candidate.executionEligibility === "running" || candidate.executionEligibility === "needs_user" || candidate.executionEligibility === "superseded") return candidate;
  if (candidate.scope === "future" || candidate.scope === "stretch") return { ...candidate, executionEligibility: "blocked" as const, blockReason: candidate.blockReason ?? "Outside Required + Committed scope until explicitly promoted." };
  const blockedBy = candidate.dependencies.filter((edge) => {
    const dependency = rawById.get(edge.dependsOnNodeId);
    return dependency && dependency.executionEligibility !== "done" && dependency.canonicalLifecycle !== "done";
  });
  return blockedBy.length ? { ...candidate, executionEligibility: "waiting" as const, blockingStatus: "dependency" } : candidate;
});
};

const genericScore = (node: WorkGraphNodeView, all: WorkGraphNodeView[]) => {
  const downstream = all.filter((candidate) => (candidate.scope === "required" || candidate.scope === "committed") && !["done", "superseded"].includes(candidate.executionEligibility) && candidate.dependencies.some((edge) => edge.dependsOnNodeId === node.id)).length;
  const scope = node.scope === "required" ? 45 : node.scope === "committed" ? 30 : -40;
  const severity = node.risk === "critical" ? 30 : node.risk === "high" ? 18 : node.risk === "medium" ? 10 : 3;
  const release = node.blockingStatus === "release" ? 30 : 0;
  const retryPenalty = Math.min(30, node.consecutiveFailureCount * 6);
  return node.priority + scope + severity + release + downstream * 20 - retryPenalty;
};

export const rankReadyWork = (nodes: WorkGraphNodeView[]) => {
  // Score each candidate once; scoring inside the comparator was O(n^2 log n).
  const scores = new Map<string, number>();
  const ready = nodes.filter((node) => node.executionEligibility === "ready" && node.scope !== "future" && node.scope !== "stretch");
  for (const node of ready) scores.set(node.id, genericScore(node, nodes));
  return ready.sort((left, right) => (scores.get(right.id) ?? 0) - (scores.get(left.id) ?? 0) || right.priority - left.priority || left.id.localeCompare(right.id));
};

export const buildParallelGroups = (ready: WorkGraphNodeView[]) => {
  const conflictKeys = (node: WorkGraphNodeView) => {
    const metadata = asRecord(node.metadata);
    const paths = asArray(metadata.touchedPaths).filter((path): path is string => typeof path === "string").map((path) => path.toLowerCase().replaceAll("\\", "/"));
    const keys = new Set<string>(paths.flatMap((path) => {
      const parts = path.split("/");
      return parts.map((_, index) => `path:${parts.slice(0, index + 1).join("/")}`);
    }));
    if (node.type === "delivery") keys.add("resource:delivery");
    if (node.type === "remediation") keys.add("resource:analysis");
    const domain = typeof metadata.domain === "string" ? metadata.domain.toLowerCase() : undefined;
    if (domain) keys.add(`domain:${domain}`);
    return keys;
  };
  const groups: string[][] = [];
  for (const node of ready) {
    const keys = conflictKeys(node);
    const group = groups.find((candidate) => candidate.every((id) => {
      const existing = ready.find((item) => item.id === id);
      if (!existing) return false;
      const existingKeys = conflictKeys(existing);
      return !Array.from(existingKeys).some((key) => keys.has(key)) && existing.type !== "delivery" && node.type !== "delivery";
    }));
    if (group) group.push(node.id);
    else groups.push([node.id]);
  }
  return groups;
};

export const getProjectWorkGraph = async (projectIdOrSlug: string): Promise<WorkGraphSnapshot> => {
  const projectId = await syncProjectWorkGraphForRead(projectIdOrSlug);
  const rawNodes = (await loadNodes(projectId)).map(nodeView);
  const nodes = deriveNodes(rawNodes);
  const ready = rankReadyWork(nodes);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const blockers = nodes.filter((node) => ["waiting", "needs_user", "blocked"].includes(node.executionEligibility)).map((node) => ({ ...node, blockedBy: node.dependencies.filter((edge) => {
    const dependency = nodesById.get(edge.dependsOnNodeId);
    return dependency && dependency.executionEligibility !== "done" && dependency.canonicalLifecycle !== "done";
  }).map((edge) => edge.dependsOnNodeId) }));
  return {
    generatedAt: new Date().toISOString(),
    nodes,
    ready,
    blockers,
    parallelGroups: buildParallelGroups(ready),
    counts: {
      total: nodes.length,
      ready: ready.length,
      running: nodes.filter((node) => node.executionEligibility === "running").length,
      waiting: nodes.filter((node) => node.executionEligibility === "waiting").length,
      needsUser: nodes.filter((node) => node.executionEligibility === "needs_user").length,
      blocked: nodes.filter((node) => node.executionEligibility === "blocked").length,
      done: nodes.filter((node) => node.executionEligibility === "done").length,
      future: nodes.filter((node) => node.scope === "future" || node.scope === "stretch").length,
    },
  };
};

const assertProjectNode = async (projectIdOrSlug: string, nodeId: string) => {
  const project = await findProject(projectIdOrSlug);
  const node = await prisma.workGraphNode.findFirst({ where: { id: nodeId, projectId: project.id }, include: { dependencies: true, dependents: true, evidence: true } });
  if (!node) throw new Error("WORK_GRAPH_NODE_NOT_FOUND");
  return { project, node };
};

export const claimReadyWork = async (projectIdOrSlug: string, actor: string, leaseMinutes = 30) => {
  const projectId = await resolveProjectId(projectIdOrSlug);
  invalidateReadSync(projectId);
  return prisma.$transaction(async (transaction) => {
    await lockWorkGraphProject(transaction, projectId);
    const now = new Date();
    const currentProject = await findProject(projectId, transaction);
    await reconcileProjectWorkGraph(transaction, currentProject, actor, now);
    // Load the complete project graph before ranking. Filtering out Future or
    // currently-owned dependency nodes here would make a dependent item look
    // runnable even though the dependency is still unresolved.
    const rows = await transaction.workGraphNode.findMany({ where: { projectId }, include: { dependencies: true, dependents: true, evidence: true } });
    const candidates = rankReadyWork(deriveNodes(rows.map(nodeView), now));
    const chosen = candidates[0];
    if (!chosen) return undefined;
    const leaseToken = randomUUID();
    const updated = await transaction.workGraphNode.updateMany({ where: { id: chosen.id, projectId, scope: { in: ["required", "committed"] }, OR: [{ executionEligibility: "ready" }, { executionEligibility: "running", leaseExpiresAt: { lt: now } }], AND: [{ OR: [{ owner: null }, { leaseExpiresAt: { lt: now } }] }] }, data: { owner: actor, leaseToken, leaseExpiresAt: new Date(now.getTime() + Math.max(5, Math.min(120, leaseMinutes)) * 60_000), executionEligibility: "running", canonicalLifecycle: "running", blockReason: null, attemptCount: { increment: 1 }, lastMeaningfulProgressAt: now } });
    if (updated.count !== 1) return undefined;
    await transaction.workGraphAuditEvent.create({ data: { projectId, nodeId: chosen.id, eventType: "work.claimed", actor, summary: `Claimed '${chosen.title}'.`, payloadJson: json({ leaseToken }) } });
    const result = await transaction.workGraphNode.findUniqueOrThrow({ where: { id: chosen.id }, include: { dependencies: true, dependents: true, evidence: true } });
    return { leaseToken, node: nodeView(result) };
  });
};

export const releaseWork = async (projectIdOrSlug: string, nodeId: string, actor: string, leaseToken: string, reason = "Lease released.") => {
  const { project, node } = await assertProjectNode(projectIdOrSlug, nodeId);
  invalidateReadSync(project.id);
  const now = new Date();
  const updated = await prisma.workGraphNode.updateMany({ where: { id: node.id, projectId: project.id, owner: actor, leaseToken, executionEligibility: "running", leaseExpiresAt: { gt: now } }, data: { owner: null, leaseToken: null, leaseExpiresAt: null, executionEligibility: "ready", canonicalLifecycle: "ready", lastMeaningfulProgressAt: now } });
  if (updated.count !== 1) throw new Error("WORK_GRAPH_LEASE_STALE");
  await prisma.workGraphAuditEvent.create({ data: { projectId: project.id, nodeId: node.id, eventType: "work.released", actor, summary: reason } });
  return getProjectWorkGraph(project.id);
};

export const reclaimExpiredWork = async (projectIdOrSlug: string, actor = "system") => {
  const projectId = await resolveProjectId(projectIdOrSlug);
  invalidateReadSync(projectId);
  const reclaimedCount = await prisma.$transaction(async (transaction) => {
    await lockWorkGraphProject(transaction, projectId);
    const now = new Date();
    const expired = await transaction.workGraphNode.findMany({ where: { projectId, leaseExpiresAt: { lt: now }, owner: { not: null }, executionEligibility: "running" }, select: { id: true, title: true, owner: true, leaseExpiresAt: true } });
    let count = 0;
    for (const node of expired) {
      const updated = await transaction.workGraphNode.updateMany({ where: { id: node.id, projectId, executionEligibility: "running", leaseExpiresAt: { lt: now } }, data: { owner: null, leaseToken: null, leaseExpiresAt: null, executionEligibility: "ready", canonicalLifecycle: "ready", consecutiveFailureCount: { increment: 1 }, blockReason: "Previous lease expired without a completion report." } });
      if (updated.count !== 1) continue;
      count += 1;
      await transaction.workGraphAuditEvent.create({ data: { projectId, nodeId: node.id, eventType: "work.reclaimed", actor, summary: `Reclaimed stale work '${node.title}'.`, payloadJson: json({ previousOwner: node.owner, expiredAt: node.leaseExpiresAt?.toISOString() }) } });
    }
    return count;
  });
  return { reclaimedCount, graph: await getProjectWorkGraph(projectId) };
};

export const recordWorkCompletion = async (projectIdOrSlug: string, nodeId: string, actor: string, leaseToken: string, input: { summary: string; evidence?: Array<{ kind: string; referenceType: string; referenceId: string; status?: string }> }) => {
  const { project, node } = await assertProjectNode(projectIdOrSlug, nodeId);
  invalidateReadSync(project.id);
  const now = new Date();
  // A completion report is itself an audit event, but it is not proof of a
  // validation, merge or deployment stage. Only persist evidence explicitly
  // supplied by the executor so the graph never upgrades an absent stage into
  // invented verified evidence.
  const evidence = input.evidence ?? [];
  await prisma.$transaction(async (transaction) => {
    const updated = await transaction.workGraphNode.updateMany({ where: { id: node.id, projectId: project.id, owner: actor, leaseToken, executionEligibility: "running", leaseExpiresAt: { gt: now } }, data: { owner: null, leaseToken: null, leaseExpiresAt: null, executionEligibility: "done", canonicalLifecycle: "done", blockingStatus: "closed", completedAt: now, lastMeaningfulProgressAt: now, consecutiveFailureCount: 0, completionEvidenceJson: evidence.length ? json(evidence) : Prisma.JsonNull } });
    if (updated.count !== 1) throw new Error("WORK_GRAPH_LEASE_STALE");
    for (const item of evidence) await transaction.workGraphEvidence.upsert({ where: { nodeId_kind_referenceType_referenceId: { nodeId: node.id, kind: item.kind, referenceType: item.referenceType, referenceId: item.referenceId } }, create: { projectId: project.id, nodeId: node.id, kind: item.kind, referenceType: item.referenceType, referenceId: item.referenceId, status: item.status ?? "verified", summary: input.summary, verifiedAt: now }, update: { status: item.status ?? "verified", summary: input.summary, verifiedAt: now } });
    await transaction.workGraphAuditEvent.create({ data: { projectId: project.id, nodeId: node.id, eventType: "work.completed", actor, summary: input.summary, payloadJson: json({ evidence }) } });
  });
  return getProjectWorkGraph(project.id);
};

export const updateWorkDependencies = async (projectIdOrSlug: string, nodeId: string, dependencyNodeIds: string[], actor: string) => {
  const projectId = await resolveProjectId(projectIdOrSlug);
  invalidateReadSync(projectId);
  const uniqueIds = Array.from(new Set(dependencyNodeIds));
  await prisma.$transaction(async (transaction) => {
    await lockWorkGraphProject(transaction, projectId);
    const node = await transaction.workGraphNode.findFirst({ where: { id: nodeId, projectId }, select: { id: true, title: true, executionEligibility: true, owner: true, leaseExpiresAt: true } });
    if (!node) throw new Error("WORK_GRAPH_NODE_NOT_FOUND");
    if (uniqueIds.includes(nodeId)) throw new Error("WORK_GRAPH_DEPENDENCY_CYCLE");
    const now = new Date();
    const hasActiveLease = node.executionEligibility === "running"
      && Boolean(node.owner && node.leaseExpiresAt && node.leaseExpiresAt.getTime() > now.getTime());
    if (hasActiveLease) throw new Error("WORK_GRAPH_ACTIVE_LEASE");
    const allNodes = await transaction.workGraphNode.findMany({ where: { projectId }, include: { dependencies: true } });
    const edges = new Map(allNodes.map((candidate) => [candidate.id, candidate.dependencies.map((edge) => edge.dependsOnNodeId)]));
    const reaches = (from: string, target: string, seen = new Set<string>()): boolean => {
      if (from === target) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      return (edges.get(from) ?? []).some((dependency) => reaches(dependency, target, seen));
    };
    for (const dependencyId of uniqueIds) {
      if (!edges.has(dependencyId) || reaches(dependencyId, node.id)) throw new Error("WORK_GRAPH_DEPENDENCY_CYCLE");
    }
    await transaction.workGraphDependency.deleteMany({ where: { projectId, nodeId: node.id } });
    if (uniqueIds.length) await transaction.workGraphDependency.createMany({ data: uniqueIds.map((dependsOnNodeId) => ({ projectId, nodeId: node.id, dependsOnNodeId, createdBy: actor })) });
    await transaction.workGraphAuditEvent.create({ data: { projectId, nodeId: node.id, eventType: "dependencies.updated", actor, summary: `Updated dependencies for '${node.title}'.`, payloadJson: json({ dependencyNodeIds: uniqueIds }) } });
  });
  return getProjectWorkGraph(projectId);
};

export const listWorkGraphHistory = async (projectIdOrSlug: string, limit = 100) => {
  const project = await findProject(projectIdOrSlug);
  return prisma.workGraphAuditEvent.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, take: Math.max(1, Math.min(200, limit)) });
};
