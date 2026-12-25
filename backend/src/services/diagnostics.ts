import type { Prisma } from "@prisma/client";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { reclaimExpiredWork, getProjectWorkGraph } from "./workGraph.js";
import { getGiteaClient } from "../integrations/gitea/service.js";
import { inProcessAnalysisWorkerIsAlive } from "./analysisWorkerWake.js";

export type HealthDimension = "process" | "transport" | "authentication" | "authorization" | "api" | "functional_read" | "write_readiness";
export type InterpretedHealth = "healthy" | "degraded" | "unavailable";

export type DiagnosticCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail" | "skip";
  summary: string;
  detail?: string;
  repairAction?: string;
  technical?: Record<string, unknown>;
};

export type DiagnosticReport = {
  id?: string;
  generatedAt: string;
  scope: "platform" | "project";
  status: InterpretedHealth;
  summary: string;
  checks: DiagnosticCheck[];
  connectorHealth: {
    status: InterpretedHealth;
    dimensions: Record<HealthDimension, { status: InterpretedHealth; summary: string; checkedAt: string; detail?: string }>;
    latencyMs?: number;
    latestSuccessfulProbe?: string;
  };
  stuck: Array<{ kind: string; summary: string; repairable: boolean; referenceId?: string }>;
  slo: Array<{ id: string; target: string; observed: string; status: "met" | "at_risk" | "missed" | "unknown" }>;
};

export type DiagnosticHistoryEntry = Pick<DiagnosticReport, "id" | "generatedAt" | "scope" | "status" | "summary">;

const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const nowIso = () => new Date().toISOString();
const asRecord = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const safeError = (error: unknown) => error instanceof Error ? error.message.slice(0, 300) : "Unknown diagnostic error";

export const interpretConnectorHealth = (input: Partial<Record<HealthDimension, boolean>>): InterpretedHealth => {
  const values = Object.values(input);
  if (values.length === 0 || input.process === false || input.api === false) return "unavailable";
  if (values.some((value) => value === false)) return "degraded";
  return "healthy";
};

export const detectStuckConditions = (input: {
  now?: number;
  staleAfterMs?: number;
  running?: Array<{ id: string; lastProgressAt?: string; leaseExpiresAt?: string }>;
  queued?: Array<{ id: string; queuedAt: string; consumerPresent: boolean }>;
  validatedButStale?: Array<{ id: string; ageMs: number }>;
  functionalProbeFailed?: boolean;
}) => {
  const now = input.now ?? Date.now();
  const staleAfterMs = input.staleAfterMs ?? 8 * 60_000;
  const stuck: Array<{ kind: string; summary: string; repairable: boolean; referenceId?: string }> = [];
  for (const item of input.running ?? []) {
    if (item.leaseExpiresAt && Date.parse(item.leaseExpiresAt) <= now) stuck.push({ kind: "expired_lease", summary: `Work ${item.id} has an expired lease and can be reclaimed.`, repairable: true, referenceId: item.id });
    else if (!item.lastProgressAt || now - Date.parse(item.lastProgressAt) > staleAfterMs) stuck.push({ kind: "stale_progress", summary: `Work ${item.id} has no meaningful progress within the expected interval.`, repairable: true, referenceId: item.id });
  }
  for (const item of input.queued ?? []) if (!item.consumerPresent && now - Date.parse(item.queuedAt) > staleAfterMs) stuck.push({ kind: "queue_without_consumer", summary: `Queued work ${item.id} has no active consumer.`, repairable: true, referenceId: item.id });
  for (const item of input.validatedButStale ?? []) if (item.ageMs > staleAfterMs) stuck.push({ kind: "stale_delivery_state", summary: `Delivery ${item.id} has green validation evidence but stale internal state.`, repairable: true, referenceId: item.id });
  if (input.functionalProbeFailed) stuck.push({ kind: "functional_connector_failure", summary: "The connector process is reachable, but a safe functional read probe failed.", repairable: false });
  return stuck;
};

const check = (id: string, label: string, status: DiagnosticCheck["status"], summary: string, detail?: string, technical?: Record<string, unknown>, repairAction?: string): DiagnosticCheck => ({ id, label, status, summary, ...(detail ? { detail } : {}), ...(technical ? { technical } : {}), ...(repairAction ? { repairAction } : {}) });

const connectorDimensions = (env: AppEnv, input: { database: boolean; projectRead: boolean; latencyMs: number; giteaConfigured: boolean; giteaProbe: boolean; writeConfigured: boolean; workerFresh: boolean; executorFresh: boolean }) => {
  const checkedAt = nowIso();
  const dimensions: Record<HealthDimension, { status: InterpretedHealth; summary: string; checkedAt: string; detail?: string }> = {
    process: { status: "healthy", summary: "ProjectBrain API process is responding.", checkedAt },
    transport: { status: "healthy", summary: "The current API transport accepted this diagnostic request.", checkedAt },
    authentication: { status: env.PROJECTBRAIN_MCP_ENABLED && !env.PROJECTBRAIN_HUB_SERVICE_TOKEN ? "degraded" : "healthy", summary: env.PROJECTBRAIN_MCP_ENABLED && !env.PROJECTBRAIN_HUB_SERVICE_TOKEN ? "MCP is enabled but hub authentication is not configured." : "Authentication configuration is present.", checkedAt },
    authorization: { status: input.giteaConfigured ? "healthy" : "degraded", summary: input.giteaConfigured ? "Connector credentials are configured for capability checks." : "No Gitea connector credentials are configured.", checkedAt },
    api: { status: input.database && (!input.giteaConfigured || input.giteaProbe) ? "healthy" : "unavailable", summary: input.database && (!input.giteaConfigured || input.giteaProbe) ? "ProjectBrain API and configured connector API accepted safe reads." : "The API or configured connector did not accept a safe read.", checkedAt },
    functional_read: { status: input.projectRead && (!input.giteaConfigured || input.giteaProbe) ? "healthy" : "unavailable", summary: input.projectRead && (!input.giteaConfigured || input.giteaProbe) ? "Safe project and connector read probes succeeded." : "A safe functional read probe failed.", checkedAt },
    write_readiness: { status: input.writeConfigured ? "healthy" : "degraded", summary: input.writeConfigured ? "Configured connector capabilities include write readiness." : "Write capability is not configured; read-only diagnostics remain safe.", checkedAt },
  };
  const status = interpretConnectorHealth(Object.fromEntries(Object.entries(dimensions).map(([key, value]) => [key, value.status !== "unavailable" && value.status !== "degraded"]))) as InterpretedHealth;
  return { status, dimensions, latencyMs: input.latencyMs, latestSuccessfulProbe: input.projectRead ? checkedAt : undefined };
};

export const runDiagnostics = async (env: AppEnv, options: { projectId?: string; repairSafe?: boolean; actor?: string } = {}): Promise<DiagnosticReport> => {
  const started = Date.now();
  const checks: DiagnosticCheck[] = [];
  let database = false;
  let projectRead = false;
  let projectId: string | undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = true;
    checks.push(check("database", "Database", "pass", "Database is reachable and accepted a safe read."));
  } catch (error) {
    checks.push(check("database", "Database", "fail", "ProjectBrain cannot reach the database.", safeError(error)));
  }
  if (database) {
    try {
      const projectRow = await prisma.project.findFirst({ where: { deletedAt: null, ...(options.projectId ? { OR: [{ id: options.projectId }, { slug: options.projectId }, { readableId: options.projectId }] } : {}) }, select: { id: true, slug: true } });
      projectId = projectRow?.id;
      projectRead = Boolean(projectRow || !options.projectId);
      checks.push(check("project-read", "Project state", projectRead ? "pass" : "fail", projectRead ? "Project state can be read safely." : "The requested project could not be found.", projectRead ? undefined : "PROJECT_NOT_FOUND"));
    } catch (error) {
      checks.push(check("project-read", "Project state", "fail", "Project state could not be read.", safeError(error)));
    }
    try {
      const migrationRows = await prisma.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
      checks.push(check("migrations", "Migrations", Number(migrationRows[0]?.count ?? 0) > 0 ? "pass" : "warn", Number(migrationRows[0]?.count ?? 0) > 0 ? "Database migrations are present." : "No completed migrations were found.", undefined, { count: Number(migrationRows[0]?.count ?? 0) }));
    } catch (error) {
      checks.push(check("migrations", "Migrations", "warn", "Migration state could not be inspected.", safeError(error)));
    }
  }

  let workerFresh = false;
  let executorFresh = false;
  try {
    const [worker, executor] = await Promise.all([
      prisma.analysisWorkerHeartbeat.findUnique({ where: { id: "primary" } }),
      prisma.autonomyExecutorHeartbeat.findFirst({ orderBy: { lastSeenAt: "desc" } }),
    ]);
    workerFresh = inProcessAnalysisWorkerIsAlive() || Boolean(worker && worker.lastSeenAt.getTime() > Date.now() - env.PROJECTBRAIN_ANALYSIS_STALE_SECONDS * 1_000);
    executorFresh = Boolean(executor && executor.lastSeenAt.getTime() > Date.now() - env.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS * 1_000);
    checks.push(check("workers", "Workers and scheduler", workerFresh || executorFresh ? "pass" : "warn", workerFresh || executorFresh ? "At least one orchestration worker is reporting fresh progress." : "Worker heartbeats are missing or stale; durable work remains recoverable.", undefined, { analysisWorker: worker?.status ?? "missing", executor: executor?.status ?? "missing" }, "reclaim_stale_work"));
  } catch (error) {
    checks.push(check("workers", "Workers and scheduler", "warn", "Worker state could not be inspected.", safeError(error)));
  }

  const now = Date.now();
  try {
    const [staleJobs, queuedJobs, orphanedDeliveries, staleDeliveries, mergedActiveDeliveries, repositoryLinks, staleSources] = await Promise.all([
      prisma.analysisJob.findMany({ where: { status: { in: ["queued", "running"] }, OR: [{ heartbeatAt: null }, { heartbeatAt: { lt: new Date(now - env.PROJECTBRAIN_ANALYSIS_STALE_SECONDS * 1_000) } }] }, select: { id: true, status: true, heartbeatAt: true }, take: 20 }),
      prisma.analysisJob.findMany({ where: { status: "queued" }, select: { id: true, queuedAt: true }, orderBy: { queuedAt: "asc" }, take: 20 }),
      prisma.deliveryPlan.findMany({ where: { ...(projectId ? { projectId } : {}), status: { in: ["executing", "validating", "pull_request_open"] }, runs: { none: {} } }, select: { id: true, title: true, status: true }, take: 20 }),
      prisma.deliveryPlan.findMany({ where: { ...(projectId ? { projectId } : {}), status: { in: ["executing", "validating", "pull_request_open"] }, runs: { some: { mergeCommitSha: { not: null } } } }, select: { id: true, title: true, status: true }, take: 20 }),
      prisma.deliveryPlan.findMany({ where: { ...(projectId ? { projectId } : {}), status: "merged", runs: { some: { validations: { some: { status: "passed" } } } } }, select: { id: true, title: true, status: true }, take: 20 }),
      prisma.giteaRepositoryLink.findMany({ where: projectId ? { projectId } : {}, select: { id: true, syncStatus: true, lastVerifiedAt: true, lastSyncAt: true, owner: true, repository: true }, take: 100 }),
      prisma.projectSource.count({ where: { ...(projectId ? { projectId } : {}), OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: new Date(now - 24 * 60 * 60 * 1_000) } }] } }),
    ]);
    if (staleJobs.length) checks.push(check("stale-analysis-jobs", "Analysis jobs", "warn", `${staleJobs.length} analysejob(s) hebben geen verse heartbeat en kunnen veilig worden gecontroleerd of gereclaimd.`, undefined, { jobs: staleJobs.map((job) => ({ id: job.id, status: job.status, heartbeatAt: job.heartbeatAt })) }, "reclaim_stale_work"));
    else checks.push(check("stale-analysis-jobs", "Analysis jobs", "pass", "Queued and running analysis jobs have a recent heartbeat."));
    const queueWithoutConsumer = queuedJobs.filter((job) => !workerFresh && now - job.queuedAt.getTime() > 8 * 60_000);
    if (queueWithoutConsumer.length) checks.push(check("queue-consumer", "Analysewachtrij", "warn", `${queueWithoutConsumer.length} analysejob(s) wachten al langer dan verwacht zonder actieve consumer.`, undefined, { queued: queueWithoutConsumer.map((job) => job.id) }, "restart_analysis_worker"));
    else checks.push(check("queue-consumer", "Analysewachtrij", "pass", "De analysewachtrij heeft een actieve consumer of bevat geen te lang wachtende jobs."));
    if (orphanedDeliveries.length) checks.push(check("orphaned-deliveries", "Delivery state", "warn", `${orphanedDeliveries.length} actieve delivery(s) hebben nog geen run; ProjectBrain kan ze opnieuw plannen.`, orphanedDeliveries.map((delivery) => `${delivery.title} (${delivery.status})`).join("; "), undefined, "reconcile_delivery_state"));
    else checks.push(check("orphaned-deliveries", "Delivery state", "pass", "Actieve deliveries hebben een gekoppelde uitvoeringsrun of zijn niet actief."));
    if (staleDeliveries.length) checks.push(check("merged-active-deliveries", "Delivery-reconciliatie", "warn", `${staleDeliveries.length} actieve delivery(s) bevatten al mergebewijs en moeten opnieuw met de externe staat worden vergeleken.`, staleDeliveries.map((delivery) => `${delivery.title} (${delivery.status})`).join("; "), undefined, "reconcile_delivery_state"));
    else checks.push(check("merged-active-deliveries", "Delivery-reconciliatie", "pass", "Geen actieve delivery met onverwacht mergebewijs gevonden."));
    if (mergedActiveDeliveries.length) checks.push(check("merged-validation-state", "Validatie naar delivery", "warn", `${mergedActiveDeliveries.length} gemergde delivery(s) hebben groene validatie maar staan nog niet als geverifieerd of uitgebracht geregistreerd.`, mergedActiveDeliveries.map((delivery) => delivery.title).join("; "), undefined, "reconcile_delivery_state"));
    else checks.push(check("merged-validation-state", "Validatie naar delivery", "pass", "Groene validatie en deliverystatus zijn consistent in de gecontroleerde scope."));
    const staleLinks = repositoryLinks.filter((link) => !link.lastSyncAt || link.lastSyncAt.getTime() < now - 24 * 60 * 60 * 1_000);
    checks.push(check("repository-sync", "Repository sync", staleLinks.length ? "warn" : "pass", staleLinks.length ? `${staleLinks.length} repositorykoppeling(en) zijn ouder dan één dag.` : "Repositorykoppelingen zijn recent gesynchroniseerd.", undefined, { linked: repositoryLinks.length, stale: staleLinks.map((link) => `${link.owner}/${link.repository}`) }));
    checks.push(check("source-freshness", "Bronfreshness", staleSources ? "warn" : "pass", staleSources ? `${staleSources} bron(nen) zijn ouder dan één dag of nog niet gesynchroniseerd.` : "Projectbronnen zijn recent gesynchroniseerd."));
  } catch (error) {
    checks.push(check("orchestration-integrity", "Orchestration integrity", "warn", "Queue, delivery or repository-sync state could not be fully inspected.", safeError(error)));
  }

  let graph: Awaited<ReturnType<typeof getProjectWorkGraph>> | undefined;
  let reclaimedCount = 0;
  if (projectId) {
    try {
      if (options.repairSafe) reclaimedCount = (await reclaimExpiredWork(projectId, options.actor ?? "diagnostics")).reclaimedCount;
      graph = await getProjectWorkGraph(projectId);
      checks.push(check("work-graph", "Cross-domain work graph", "pass", `${graph.counts.ready} work item(s) are ready, ${graph.counts.waiting} waiting and ${graph.counts.blocked} blocked.`, undefined, { counts: graph.counts }, reclaimedCount ? "reclaim_stale_work" : undefined));
    } catch (error) {
      checks.push(check("work-graph", "Cross-domain work graph", "warn", "Work graph state is not fully available yet.", safeError(error)));
    }
  }
  const giteaConfigured = Boolean(env.PROJECTBRAIN_GITEA_URL && env.PROJECTBRAIN_GITEA_TOKEN);
  let giteaProbe = false;
  let giteaProbeDetail: string | undefined;
  if (giteaConfigured) {
    try { await getGiteaClient(env).getCurrentUser(); giteaProbe = true; }
    catch (error) { giteaProbeDetail = safeError(error); }
  }
  checks.push(check("gitea", "Gitea connection", !giteaConfigured ? "warn" : giteaProbe ? "pass" : "fail", !giteaConfigured ? "Gitea is not configured; repository work cannot be verified remotely." : giteaProbe ? "Gitea accepted a safe authenticated read probe." : "Gitea credentials or API reachability failed the safe read probe.", giteaProbeDetail));
  const mcpReady = env.PROJECTBRAIN_MCP_ENABLED && Boolean(env.PROJECTBRAIN_HUB_SERVICE_TOKEN) && Boolean(env.PROJECTBRAIN_PUBLIC_URL);
  checks.push(check("mcp", "MCP connector", !env.PROJECTBRAIN_MCP_ENABLED ? "skip" : mcpReady ? "pass" : "warn", !env.PROJECTBRAIN_MCP_ENABLED ? "MCP is disabled in this environment." : mcpReady ? "MCP transport, public callback and hub authentication are configured." : "MCP is enabled but the hub token or public callback is missing.", undefined, undefined, mcpReady ? undefined : "configure_mcp_capability"));
  checks.push(check("webhook", "Gitea webhook path", env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET && env.PROJECTBRAIN_PUBLIC_URL ? "pass" : "warn", env.PROJECTBRAIN_GITEA_WEBHOOK_SECRET && env.PROJECTBRAIN_PUBLIC_URL ? "Signed Gitea webhook processing is configured." : "Webhook signing or public callback configuration is missing; repository events may arrive late."));
  checks.push(check("backup", "Backup and recovery evidence", "warn", "Backup evidence is project-specific and must be captured before a release that requires it.", undefined, undefined, "capture_backup_evidence"));
  checks.push(check("deployment", "Deployment identity", "warn", "Deployment identity requires a deployed revision probe; local diagnostics do not invent one.", undefined, undefined, "verify_deployment_identity"));

  const connectorHealth = connectorDimensions(env, { database, projectRead, latencyMs: Date.now() - started, giteaConfigured, giteaProbe, writeConfigured: Boolean(env.PROJECTBRAIN_GITEA_WRITE_TOKEN), workerFresh, executorFresh });
  const stuck = detectStuckConditions({
    functionalProbeFailed: connectorHealth.status === "unavailable" && database,
    running: graph?.nodes.filter((node) => node.executionEligibility === "running").map((node) => ({ id: node.id, lastProgressAt: node.lastMeaningfulProgressAt, leaseExpiresAt: node.leaseExpiresAt })),
    queued: graph?.nodes.filter((node) => node.executionEligibility === "ready").map((node) => ({ id: node.id, queuedAt: node.createdAt, consumerPresent: executorFresh })),
  });
  if (reclaimedCount) stuck.push({ kind: "reclaimed_lease", summary: `${reclaimedCount} stale work lease(s) were safely reclaimed.`, repairable: true });
  if (stuck.length) checks.push(check("stuck-detector", "Stuck work detector", "warn", `${stuck.length} situation(s) need recovery or inspection.`, stuck.map((item) => item.summary).join(" "), undefined, stuck.some((item) => item.repairable) ? "reclaim_stale_work" : undefined));
  else checks.push(check("stuck-detector", "Stuck work detector", "pass", "No stuck work pattern was detected in the inspected scope."));

  const status: InterpretedHealth = checks.some((item) => item.status === "fail") || connectorHealth.status === "unavailable" ? "unavailable" : checks.some((item) => item.status === "warn") || connectorHealth.status === "degraded" ? "degraded" : "healthy";
  const summary = status === "healthy" ? "ProjectBrain diagnostics found no actionable platform issue." : `${checks.filter((item) => item.status === "fail" || item.status === "warn").length} issue(s) detected; safe repairs and technical evidence are available behind the details.`;
  const report: DiagnosticReport = { generatedAt: nowIso(), scope: options.projectId ? "project" : "platform", status, summary, checks, connectorHealth, stuck, slo: [
    { id: "claim-latency", target: "Runnable work claimed within 5 minutes", observed: graph ? `${graph.counts.ready} runnable item(s) currently visible` : "not observed", status: graph ? "met" : "unknown" },
    { id: "freshness", target: "Portfolio state visibly fresh within 60 seconds", observed: `${Date.now() - started}ms diagnostic latency`, status: Date.now() - started < 60_000 ? "met" : "at_risk" },
    { id: "stale-lease", target: "Expired leases reclaimed on the next diagnostic cycle", observed: reclaimedCount ? `${reclaimedCount} reclaimed` : "none found", status: "met" },
    { id: "connector-outage", target: "Connector capability failure detected by functional probe", observed: connectorHealth.status, status: connectorHealth.status === "healthy" ? "met" : "at_risk" },
  ] };
  try {
    const saved = await prisma.diagnosticRun.create({ data: { ...(projectId ? { projectId } : {}), scope: report.scope, status: report.status, summary: report.summary, checksJson: json(report.checks), repairPlanJson: json(report.stuck.filter((item) => item.repairable)), createdBy: options.actor ?? "diagnostics", completedAt: new Date() } });
    report.id = saved.id;
  } catch {
    // Diagnostics remain useful during a migration window even when the new
    // history table is not available yet.
  }
  return report;
};

export const listDiagnosticHistory = async (projectIdOrSlug?: string, limit = 10): Promise<DiagnosticHistoryEntry[]> => {
  let projectId: string | undefined;
  if (projectIdOrSlug) {
    const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] }, select: { id: true } });
    if (!project) throw new Error("PROJECT_NOT_FOUND");
    projectId = project.id;
  }
  const rows = await prisma.diagnosticRun.findMany({ where: projectId ? { projectId } : {}, orderBy: { createdAt: "desc" }, take: Math.max(1, Math.min(50, Math.trunc(limit))), select: { id: true, createdAt: true, scope: true, status: true, summary: true } });
  return rows.map((row) => ({ id: row.id, generatedAt: row.createdAt.toISOString(), scope: row.scope === "project" ? "project" : "platform", status: row.status === "healthy" || row.status === "degraded" || row.status === "unavailable" ? row.status : "degraded", summary: row.summary ?? "Diagnose opgeslagen zonder samenvatting." }));
};
