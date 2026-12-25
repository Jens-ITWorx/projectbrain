import { createHash, randomUUID } from "node:crypto";
import { FindingSeverity, FindingStatus, InvestigationStatus, IssueSyncMode, type Prisma } from "@prisma/client";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getGiteaIssueClient } from "../integrations/gitea/service.js";
import type { GiteaIssue, GiteaLabel } from "../integrations/gitea/types.js";
import { createFeatureDelivery, markFeatureDeliveryVerified, type FeatureDeliveryInput } from "./featureDeliveryRepository.js";
import { createPortfolioAnalysisJob } from "./analysisJobRepository.js";

export type FindingEvidence = Record<string, unknown>;
export type DetectedFinding = { severity: "info" | "warning" | "critical"; code: string; message: string; subject?: string; evidence?: FindingEvidence };
type FindingScope = {
  jobId: string;
  analysisJobItemId: string;
  projectId?: string;
  repositoryLinkId?: string;
  owner: string;
  repository: string;
  defaultBranch: string;
  findings: DetectedFinding[];
  evaluatedRuleCodes?: string[];
};

const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const severityRank: Record<FindingSeverity, number> = { info: 1, warning: 2, critical: 3 };
const baseRiskBySeverity: Record<FindingSeverity, number> = { info: 20, warning: 60, critical: 90 };
const terminalInvestigationStatuses: InvestigationStatus[] = [InvestigationStatus.resolved, InvestigationStatus.failed, InvestigationStatus.cancelled];

const projectByIdOrSlug = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  return project;
};

const subjectFor = (finding: DetectedFinding, defaultBranch: string) => finding.subject ?? (finding.code === "DEFAULT_BRANCH_UNPROTECTED" ? defaultBranch : "repository");
export const repositoryFindingFingerprint = (owner: string, repository: string, code: string, subject: string) => createHash("sha256").update(`${owner.toLowerCase()}/${repository.toLowerCase()}:${code}:${subject}`).digest("hex");
const titleFor = (finding: DetectedFinding, owner: string, repository: string) => `[ProjectBrain] ${finding.code.replaceAll("_", " ").toLowerCase()} in ${owner}/${repository}`;

const evidenceNumber = (finding: DetectedFinding, key: string) => {
  const value = finding.evidence?.[key];
  return typeof value === "number" ? value : 0;
};
const evidenceString = (finding: DetectedFinding, key: string) => {
  const value = finding.evidence?.[key];
  return typeof value === "string" ? value : undefined;
};
export const findingRiskScore = (finding: DetectedFinding) => {
  const scopeBonus = evidenceString(finding, "scope") === "default_branch" ? 8 : evidenceString(finding, "scope") === "scheduled" ? 4 : 0;
  const persistenceBonus = Math.min(4, Math.max(0, evidenceNumber(finding, "consecutiveFailures") - 1));
  const ruleBonus = finding.code === "DEFAULT_BRANCH_ACTION_FAILED" ? 2 : finding.code === "DEFAULT_BRANCH_IS_AGENT_BRANCH" ? 3 : 0;
  return Math.min(100, baseRiskBySeverity[finding.severity as FindingSeverity] + scopeBonus + persistenceBonus + ruleBonus);
};

const legacyMigrationCandidate = (finding: DetectedFinding) => finding.severity === "critical" && new Set(["DEFAULT_BRANCH_ACTION_FAILED", "SCHEDULED_ACTION_FAILED"]).has(finding.code);

export const reconcileRepositoryFindings = async (scope: FindingScope) => {
  const now = new Date();
  const observedFingerprints = scope.findings.map((finding) => repositoryFindingFingerprint(scope.owner, scope.repository, finding.code, subjectFor(finding, scope.defaultBranch)));
  return prisma.$transaction(async (tx) => {
    const reconciled = [];
    for (let index = 0; index < scope.findings.length; index += 1) {
      const detected = scope.findings[index];
      const severity = detected.severity as FindingSeverity;
      const subject = subjectFor(detected, scope.defaultBranch);
      const fingerprint = observedFingerprints[index];
      let existing = await tx.repositoryFinding.findUnique({ where: { fingerprint } });
      if (!existing && legacyMigrationCandidate(detected)) {
        const legacy = await tx.repositoryFinding.findFirst({
          where: {
            owner: { equals: scope.owner, mode: "insensitive" },
            repository: { equals: scope.repository, mode: "insensitive" },
            ruleCode: "LATEST_ACTION_FAILED",
            status: { notIn: [FindingStatus.resolved, FindingStatus.suppressed] },
          },
          orderBy: { lastSeenAt: "desc" },
        });
        if (legacy) {
          existing = await tx.repositoryFinding.update({
            where: { id: legacy.id },
            data: {
              fingerprint,
              ruleCode: detected.code,
              subject,
              status: legacy.status === FindingStatus.issue_open ? FindingStatus.triaged : legacy.status,
            },
          });
        }
      }
      const suppressionExpired = existing?.status === FindingStatus.suppressed && existing.suppressedUntil && existing.suppressedUntil <= now;
      const nextStatus = existing?.status === FindingStatus.resolved || suppressionExpired ? FindingStatus.regressed : existing?.status ?? FindingStatus.new;
      const finding = existing
        ? await tx.repositoryFinding.update({ where: { id: existing.id }, data: {
          projectId: scope.projectId || existing.projectId, repositoryLinkId: scope.repositoryLinkId || existing.repositoryLinkId,
          owner: scope.owner, repository: scope.repository,
          title: titleFor(detected, scope.owner, scope.repository), message: detected.message, severity, riskScore: findingRiskScore(detected),
          status: nextStatus, occurrenceCount: existing.lastAnalysisJobId === scope.jobId ? existing.occurrenceCount : { increment: 1 }, clearCount: 0, lastSeenAt: now, lastAnalysisJobId: scope.jobId,
          resolvedAt: null, ...(suppressionExpired ? { suppressedAt: null, suppressedUntil: null, suppressionReason: null } : {}),
        } })
        : await tx.repositoryFinding.create({ data: {
          fingerprint, projectId: scope.projectId || undefined, repositoryLinkId: scope.repositoryLinkId,
          owner: scope.owner, repository: scope.repository, ruleCode: detected.code, subject,
          title: titleFor(detected, scope.owner, scope.repository), message: detected.message, severity,
          confidence: 95, riskScore: findingRiskScore(detected), status: FindingStatus.new, firstSeenAt: now, lastSeenAt: now, lastAnalysisJobId: scope.jobId,
        } });
      await tx.findingOccurrence.upsert({
        where: { findingId_analysisJobItemId: { findingId: finding.id, analysisJobItemId: scope.analysisJobItemId } },
        create: { findingId: finding.id, analysisJobItemId: scope.analysisJobItemId, observed: true, detailJson: toJson(detected) },
        update: { observed: true, detailJson: toJson(detected) },
      });
      reconciled.push(finding);
    }

    const missing = await tx.repositoryFinding.findMany({
      where: {
        owner: { equals: scope.owner, mode: "insensitive" },
        repository: { equals: scope.repository, mode: "insensitive" },
        fingerprint: { notIn: observedFingerprints },
        status: { notIn: [FindingStatus.resolved, FindingStatus.suppressed] },
      },
    });
    for (const finding of missing) {
      if (!scope.evaluatedRuleCodes?.includes(finding.ruleCode)) continue;
      if (finding.lastAnalysisJobId === scope.jobId) continue;
      const clearCount = finding.clearCount + 1;
      await tx.repositoryFinding.update({ where: { id: finding.id }, data: {
        clearCount,
        ...(clearCount >= 2 ? { status: FindingStatus.resolved, resolvedAt: now } : {}),
        lastAnalysisJobId: scope.jobId,
      } });
      await tx.findingOccurrence.upsert({
        where: { findingId_analysisJobItemId: { findingId: finding.id, analysisJobItemId: scope.analysisJobItemId } },
        create: { findingId: finding.id, analysisJobItemId: scope.analysisJobItemId, observed: false },
        update: { observed: false },
      });
    }
    return reconciled;
  });
};

const findingInclude = {
  project: { select: { id: true, slug: true, name: true } },
  repositoryLink: true,
  issueLink: true,
  investigations: { orderBy: { createdAt: "desc" as const }, take: 3, include: { deliveryPlan: { select: { id: true, slug: true, title: true, status: true, approvalState: true } } } },
  occurrences: { where: { observed: true }, orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }], take: 1, select: { observed: true, detailJson: true, createdAt: true } },
} satisfies Prisma.RepositoryFindingInclude;

export const listRepositoryFindings = async (input: { projectId?: string; statuses?: FindingStatus[]; severities?: FindingSeverity[]; limit?: number; cursor?: string }) => {
  const project = input.projectId ? await projectByIdOrSlug(input.projectId) : undefined;
  const cursor = Number.parseInt(input.cursor ?? "0", 10);
  if (!Number.isInteger(cursor) || cursor < 0) throw new Error("FINDING_CURSOR_INVALID");
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const rows = await prisma.repositoryFinding.findMany({
    where: { ...(project ? { projectId: project.id } : {}), ...(input.statuses?.length ? { status: { in: input.statuses } } : {}), ...(input.severities?.length ? { severity: { in: input.severities } } : {}) },
    orderBy: [{ riskScore: "desc" }, { lastSeenAt: "desc" }, { id: "asc" }], skip: cursor, take: limit + 1, include: findingInclude,
  });
  return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? String(cursor + limit) : undefined };
};

export const getRepositoryFinding = async (findingId: string) => {
  const finding = await prisma.repositoryFinding.findUnique({ where: { id: findingId }, include: {
    ...findingInclude,
    occurrences: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20, include: { analysisJobItem: { select: { jobId: true, status: true, summary: true, createdAt: true } } } },
  } });
  if (!finding) throw new Error("FINDING_NOT_FOUND");
  return finding;
};

export const suppressRepositoryFinding = async (findingId: string, reason: string, until?: Date) => {
  const finding = await prisma.repositoryFinding.update({ where: { id: findingId }, data: { status: FindingStatus.suppressed, suppressionReason: reason, suppressedAt: new Date(), suppressedUntil: until } });
  return finding;
};

export const getFindingAutomationPolicy = async (projectIdOrSlug: string) => {
  const project = await projectByIdOrSlug(projectIdOrSlug);
  return prisma.findingAutomationPolicy.upsert({ where: { projectId: project.id }, create: { projectId: project.id }, update: {} });
};

export const updateFindingAutomationPolicy = async (projectIdOrSlug: string, input: {
  enabled?: boolean; issueSyncMode?: IssueSyncMode; minimumSeverity?: FindingSeverity; minimumOccurrences?: number; maxIssuesPerRun?: number;
  autoCloseResolved?: boolean; autoReopenRegressed?: boolean; scheduledAnalysis?: boolean; scheduleMinutes?: number; updatedBy: string;
}) => {
  const project = await projectByIdOrSlug(projectIdOrSlug);
  return prisma.findingAutomationPolicy.upsert({
    where: { projectId: project.id },
    create: { projectId: project.id, ...input },
    update: input,
  });
};

export const findingIssueMarker = (finding: { id: string; fingerprint: string }) => `<!-- projectbrain:finding=${finding.id} fingerprint=${finding.fingerprint} -->`;
const latestObservedDetection = (finding: Awaited<ReturnType<typeof getRepositoryFinding>>): DetectedFinding | undefined => {
  const detail = finding.occurrences.find((occurrence) => occurrence.observed)?.detailJson;
  return detail && typeof detail === "object" && !Array.isArray(detail) ? detail as DetectedFinding : undefined;
};

export const renderFindingEvidence = (evidence?: FindingEvidence) => {
  if (!evidence) return "";
  const entries = [
    ["Workflow", evidence.workflow],
    ["Branch", evidence.branch],
    ["Event", evidence.event],
    ["Conclusie", evidence.conclusion],
    ["Opeenvolgende failures", evidence.consecutiveFailures],
    ["Voltooid", evidence.completedAt],
  ].filter((entry): entry is [string, string | number] => typeof entry[1] === "string" || typeof entry[1] === "number");
  const runUrl = typeof evidence.runUrl === "string" ? evidence.runUrl : undefined;
  if (runUrl) entries.unshift(["Gitea Actions-run", `[open run](${runUrl})`]);
  if (!entries.length) return "";
  return `\n## Bewijs\n\n${entries.map(([label, value]) => `- **${label}:** ${value}`).join("\n")}\n`;
};

const issueBodyFor = (finding: Awaited<ReturnType<typeof getRepositoryFinding>>) => `${findingIssueMarker(finding)}

## ProjectBrain-bevinding

${finding.message}

- **Repository:** \`${finding.owner}/${finding.repository}\`
- **Regel:** \`${finding.ruleCode}\`
- **Ernst:** ${finding.severity}
- **Vertrouwen:** ${finding.confidence}%
- **Eerste detectie:** ${finding.firstSeenAt.toISOString()}
- **Laatste detectie:** ${finding.lastSeenAt.toISOString()}
- **Waarnemingen:** ${finding.occurrenceCount}
${renderFindingEvidence(latestObservedDetection(finding)?.evidence)}

Dit issue wordt idempotent beheerd door ProjectBrain. Onderzoek en codewijzigingen blijven onder de ProjectBrain-deliverygoedkeuring vallen.`;

const labelDefinitions = (finding: { severity: FindingSeverity; ruleCode: string }) => [
  { name: "projectbrain", color: "6d28d9", description: "Automatisch beheerd door ProjectBrain" },
  { name: `severity:${finding.severity}`, color: finding.severity === FindingSeverity.critical ? "dc2626" : finding.severity === FindingSeverity.warning ? "f59e0b" : "2563eb", description: "ProjectBrain finding severity" },
  { name: `finding:${finding.ruleCode.toLowerCase().replaceAll("_", "-")}`, color: "475569", description: `ProjectBrain rule ${finding.ruleCode}` },
];

const ensureLabels = async (env: AppEnv, owner: string, repository: string, finding: { severity: FindingSeverity; ruleCode: string }): Promise<GiteaLabel[]> => {
  const client = getGiteaIssueClient(env);
  const existing = await client.listLabels(owner, repository);
  const labels: GiteaLabel[] = [];
  for (const definition of labelDefinitions(finding)) {
    const label = existing.find((candidate) => candidate.name === definition.name) ?? await client.createLabel(owner, repository, definition);
    labels.push(label);
  }
  return labels;
};

const persistIssueLink = async (finding: Awaited<ReturnType<typeof getRepositoryFinding>>, issue: GiteaIssue, body: string) => prisma.$transaction(async (tx) => {
  const bodyFingerprint = createHash("sha256").update(body).digest("hex");
  const link = await tx.giteaIssueLink.upsert({
    where: { findingId: finding.id },
    create: { findingId: finding.id, owner: finding.owner, repository: finding.repository, issueNumber: issue.number, issueUrl: issue.html_url, state: issue.state, title: issue.title, bodyFingerprint, lastSyncedAt: new Date(), closedAt: issue.state === "closed" ? new Date(issue.closed_at ?? Date.now()) : undefined },
    update: { issueNumber: issue.number, issueUrl: issue.html_url, state: issue.state, title: issue.title, bodyFingerprint, lastSyncedAt: new Date(), closedAt: issue.state === "closed" ? new Date(issue.closed_at ?? Date.now()) : null },
  });
  if (finding.projectId) await tx.outboxEvent.create({ data: { eventId: randomUUID(), projectId: finding.projectId, aggregateType: "finding", aggregateId: finding.id, eventType: "finding.issue.synced", payloadJson: toJson({ issueNumber: issue.number, issueUrl: issue.html_url, state: issue.state }) } });
  await tx.repositoryFinding.update({ where: { id: finding.id }, data: { status: issue.state === "open" ? FindingStatus.issue_open : finding.status } });
  return link;
});

export const syncFindingIssue = async (env: AppEnv, findingId: string, actor = "system") => {
  const finding = await getRepositoryFinding(findingId);
  if (!finding.repositoryLink || finding.repositoryLink.accessMode !== "read_write") throw new Error("FINDING_REPOSITORY_WRITE_LINK_REQUIRED");
  if (finding.status === FindingStatus.resolved || finding.status === FindingStatus.suppressed) throw new Error("FINDING_ISSUE_CREATION_FORBIDDEN");
  const client = getGiteaIssueClient(env);
  const body = issueBodyFor(finding);
  const marker = findingIssueMarker(finding);
  const labels = await ensureLabels(env, finding.owner, finding.repository, finding);
  let issue: GiteaIssue | undefined;
  if (finding.issueLink) {
    issue = await client.getIssue(finding.owner, finding.repository, finding.issueLink.issueNumber);
  } else {
    issue = (await client.listIssues(finding.owner, finding.repository, "all", 1, 100)).find((candidate) => candidate.body?.includes(marker));
  }
  if (!issue) issue = await client.createIssue(finding.owner, finding.repository, { title: finding.title, body, labels: labels.map((label) => label.id) });
  else {
    issue = await client.editIssue(finding.owner, finding.repository, issue.number, { title: finding.title, body, ...(issue.state === "closed" ? { state: "open" as const } : {}) });
    await client.replaceIssueLabels(finding.owner, finding.repository, issue.number, labels.map((label) => label.id));
  }
  const link = await persistIssueLink(finding, issue, body);
  return { finding: await getRepositoryFinding(finding.id), issue, link, actor };
};

export const closeResolvedFindingIssue = async (env: AppEnv, findingId: string, summary: string) => {
  const finding = await getRepositoryFinding(findingId);
  if (!finding.issueLink || finding.issueLink.state === "closed") return finding;
  const client = getGiteaIssueClient(env);
  await client.createIssueComment(finding.owner, finding.repository, finding.issueLink.issueNumber, `ProjectBrain-verificatie: ${summary}`);
  const issue = await client.editIssue(finding.owner, finding.repository, finding.issueLink.issueNumber, { state: "closed" });
  await persistIssueLink(finding, issue, issueBodyFor(finding));
  return getRepositoryFinding(finding.id);
};

export const closeAutomaticallyResolvedFindingIssues = async (env: AppEnv) => {
  const findings = await prisma.repositoryFinding.findMany({
    where: { status: FindingStatus.resolved, projectId: { not: null }, issueLink: { state: "open" } },
    include: { project: { include: { findingAutomationPolicy: true } }, issueLink: true },
    orderBy: [{ resolvedAt: "asc" }, { id: "asc" }],
    take: 25,
  });
  const closed: string[] = [];
  for (const finding of findings) {
    const policy = finding.project?.findingAutomationPolicy ?? (finding.projectId ? await getFindingAutomationPolicy(finding.projectId) : undefined);
    if (!policy?.autoCloseResolved) continue;
    try {
      await closeResolvedFindingIssue(env, finding.id, "Twee opeenvolgende analyses vonden de bevinding niet meer.");
      closed.push(finding.id);
    } catch (error) {
      console.warn(JSON.stringify({ event: "finding_issue_close_failed", findingId: finding.id, code: error instanceof Error ? error.message : "FINDING_ISSUE_CLOSE_FAILED" }));
    }
  }
  return closed;
};

export const reconcileFindingIssueWebhook = async (input: { owner: string; repository: string; issueNumber: number; state: string; title: string; url: string; actor: string }) => {
  const link = await prisma.giteaIssueLink.findUnique({ where: { owner_repository_issueNumber: { owner: input.owner, repository: input.repository, issueNumber: input.issueNumber } }, include: { finding: true } });
  if (!link) return undefined;
  return prisma.$transaction(async (tx) => {
    await tx.giteaIssueLink.update({ where: { id: link.id }, data: { state: input.state, title: input.title, issueUrl: input.url, lastSyncedAt: new Date(), closedAt: input.state === "closed" ? new Date() : null } });
    const wasResolved = link.finding.status === FindingStatus.resolved || Boolean(link.finding.resolvedAt);
    const status = input.state === "open" ? FindingStatus.issue_open : wasResolved ? FindingStatus.resolved : FindingStatus.suppressed;
    const finding = await tx.repositoryFinding.update({ where: { id: link.findingId }, data: {
      status,
      ...(status === FindingStatus.resolved ? { suppressedAt: null, suppressedUntil: null, suppressionReason: null } : {}),
      ...(status === FindingStatus.suppressed ? { suppressedAt: new Date(), suppressionReason: `Gitea issue handmatig gesloten door ${input.actor}` } : {}),
    } });
    if (finding.projectId) await tx.outboxEvent.create({ data: { eventId: randomUUID(), projectId: finding.projectId, aggregateType: "finding", aggregateId: finding.id, eventType: "finding.issue.webhook", payloadJson: toJson(input) } });
    return finding;
  });
};

export const startFindingInvestigation = async (env: AppEnv, findingId: string, actor: string) => {
  const finding = await getRepositoryFinding(findingId);
  const active = finding.investigations.find((investigation) => !terminalInvestigationStatuses.includes(investigation.status));
  if (active) return active;
  const client = getGiteaIssueClient(env);
  const [repository, branches, pullRequests, actionRuns, issue, comments, root] = await Promise.all([
    client.getRepository(finding.owner, finding.repository),
    client.listBranches(finding.owner, finding.repository),
    client.listPullRequests(finding.owner, finding.repository, "open"),
    client.listActionRuns(finding.owner, finding.repository, { limit: 10 }),
    finding.issueLink ? client.getIssue(finding.owner, finding.repository, finding.issueLink.issueNumber) : Promise.resolve(undefined),
    finding.issueLink ? client.listIssueComments(finding.owner, finding.repository, finding.issueLink.issueNumber) : Promise.resolve([]),
    client.getContents(finding.owner, finding.repository, "", finding.repositoryLink?.defaultBranch ?? repositoryDefault(finding)).catch(() => []),
  ]);
  const rootEntries = (Array.isArray(root) ? root : [root]).slice(0, 50).map(({ content: _content, ...entry }) => entry);
  const context = {
    finding: { id: finding.id, title: finding.title, message: finding.message, ruleCode: finding.ruleCode, severity: finding.severity, confidence: finding.confidence, occurrenceCount: finding.occurrenceCount, firstSeenAt: finding.firstSeenAt, lastSeenAt: finding.lastSeenAt },
    repository: { fullName: `${finding.owner}/${finding.repository}`, defaultBranch: repository.default_branch, archived: repository.archived, private: repository.private },
    branches: branches.slice(0, 30), pullRequests: pullRequests.slice(0, 10), actionRuns: actionRuns.workflow_runs.slice(0, 10), rootEntries,
    issue: issue ? { number: issue.number, title: issue.title, body: issue.body.slice(0, 10_000), state: issue.state, url: issue.html_url, comments: comments.slice(-10).map((comment) => ({ body: comment.body.slice(0, 2_000), author: comment.user?.login, createdAt: comment.created_at })) } : undefined,
  };
  const investigation = await prisma.$transaction(async (tx) => {
    const created = await tx.findingInvestigation.create({ data: { findingId: finding.id, projectId: finding.projectId, actor, status: InvestigationStatus.ready, contextJson: toJson(context) } });
    await tx.repositoryFinding.update({ where: { id: finding.id }, data: { status: FindingStatus.investigating } });
    if (finding.projectId) await tx.outboxEvent.create({ data: { eventId: randomUUID(), projectId: finding.projectId, aggregateType: "investigation", aggregateId: created.id, eventType: "finding.investigation.ready", payloadJson: toJson({ findingId: finding.id, actor }) } });
    return created;
  });
  return investigation;
};

const repositoryDefault = (finding: Awaited<ReturnType<typeof getRepositoryFinding>>) => finding.repositoryLink?.defaultBranch ?? "main";

export const getFindingInvestigation = async (investigationId: string) => {
  const investigation = await prisma.findingInvestigation.findUnique({ where: { id: investigationId }, include: { finding: { include: { issueLink: true, repositoryLink: true } }, deliveryPlan: true } });
  if (!investigation) throw new Error("FINDING_INVESTIGATION_NOT_FOUND");
  return investigation;
};

export const saveFindingInvestigationConclusion = async (investigationId: string, input: { diagnosis: string; rootCause: string; proposedChanges: string[]; confidence: number; conclusion: string }) => {
  const investigation = await getFindingInvestigation(investigationId);
  if (terminalInvestigationStatuses.includes(investigation.status)) throw new Error("FINDING_INVESTIGATION_LOCKED");
  return prisma.$transaction(async (tx) => {
    const updated = await tx.findingInvestigation.update({ where: { id: investigation.id }, data: { status: InvestigationStatus.concluded, diagnosis: input.diagnosis, rootCause: input.rootCause, proposedChangesJson: toJson(input.proposedChanges), confidence: input.confidence, conclusion: input.conclusion, concludedAt: new Date() } });
    await tx.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: FindingStatus.triaged } });
    return updated;
  });
};

export const createDeliveryFromFindingInvestigation = async (investigationId: string, input: FeatureDeliveryInput, actor: string) => {
  const investigation = await getFindingInvestigation(investigationId);
  if (!investigation.projectId) throw new Error("FINDING_PROJECT_LINK_REQUIRED");
  if (investigation.deliveryPlanId) throw new Error("FINDING_DELIVERY_ALREADY_EXISTS");
  if (investigation.status !== InvestigationStatus.concluded) throw new Error("FINDING_INVESTIGATION_CONCLUSION_REQUIRED");
  const delivery = await createFeatureDelivery(investigation.projectId, input, actor);
  const plan = await prisma.deliveryPlan.findFirstOrThrow({ where: { projectId: investigation.projectId, OR: [{ id: delivery.id }, { slug: delivery.id }] } });
  await prisma.$transaction([
    prisma.findingInvestigation.update({ where: { id: investigation.id }, data: { deliveryPlanId: plan.id, status: InvestigationStatus.planned } }),
    prisma.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: FindingStatus.planned } }),
  ]);
  return { delivery, investigation: await getFindingInvestigation(investigation.id) };
};

export const queueFindingVerificationForDelivery = async (env: AppEnv, projectIdOrSlug: string, deliveryId: string) => {
  const project = await projectByIdOrSlug(projectIdOrSlug);
  const plan = await prisma.deliveryPlan.findFirst({ where: { projectId: project.id, OR: [{ id: deliveryId }, { slug: deliveryId }] }, include: { findingInvestigation: { include: { finding: true } } } });
  const investigation = plan?.findingInvestigation;
  if (!plan || !investigation?.finding.repositoryLinkId) return undefined;
  if (new Set<InvestigationStatus>([InvestigationStatus.verifying, InvestigationStatus.resolved, InvestigationStatus.failed, InvestigationStatus.cancelled]).has(investigation.status)) return undefined;
  const result = await createPortfolioAnalysisJob(env, `system:verification:${plan.id}`, { repositoryIds: [investigation.finding.repositoryLinkId], includeBranches: true, includePullRequests: true, includeActions: true });
  await prisma.$transaction([
    prisma.findingInvestigation.update({ where: { id: investigation.id }, data: { status: InvestigationStatus.verifying } }),
    prisma.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: FindingStatus.verifying } }),
  ]);
  return { job: result.job, investigationId: investigation.id, findingId: investigation.findingId };
};

export const finalizeFindingVerificationForJob = async (env: AppEnv, jobId: string) => {
  // Usually nothing is being verified: then one query ends this step instead
  // of loading every item with every occurrence (and its detail JSON) of a
  // portfolio-wide job and querying investigations once per repository.
  const verifying = await prisma.findingInvestigation.findMany({ where: { status: InvestigationStatus.verifying }, include: { finding: { include: { issueLink: true } }, deliveryPlan: true } });
  const completed: Array<{ findingId: string; resolved: boolean }> = [];
  if (!verifying.length) return completed;
  const repositoryKey = (owner: string, repository: string) => `${owner}\u0000${repository}`;
  const investigationsByRepository = new Map<string, typeof verifying>();
  for (const investigation of verifying) {
    const key = repositoryKey(investigation.finding.owner, investigation.finding.repository);
    investigationsByRepository.set(key, [...(investigationsByRepository.get(key) ?? []), investigation]);
  }
  const items = await prisma.analysisJobItem.findMany({
    where: { jobId, status: "succeeded", OR: verifying.map((investigation) => ({ owner: investigation.finding.owner, repository: investigation.finding.repository })) },
    select: { status: true, owner: true, repository: true, findingOccurrences: { select: { findingId: true, observed: true } } },
  });
  for (const item of items) {
    if (item.status !== "succeeded") continue;
    const key = repositoryKey(item.owner, item.repository);
    const investigations = investigationsByRepository.get(key) ?? [];
    // Each investigation is concluded once, even if a repository appears twice.
    investigationsByRepository.delete(key);
    for (const investigation of investigations) {
      const observed = item.findingOccurrences.some((occurrence) => occurrence.findingId === investigation.findingId && occurrence.observed);
      if (observed) {
        await prisma.$transaction([
          prisma.findingInvestigation.update({ where: { id: investigation.id }, data: { status: InvestigationStatus.failed, completedAt: new Date(), conclusion: "De bevinding is na de merge opnieuw waargenomen." } }),
          prisma.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: FindingStatus.regressed } }),
        ]);
        if (investigation.finding.issueLink) await getGiteaIssueClient(env).createIssueComment(item.owner, item.repository, investigation.finding.issueLink.issueNumber, "ProjectBrain-verificatie mislukt: de bevinding is na de merge opnieuw waargenomen.").catch(() => undefined);
        completed.push({ findingId: investigation.findingId, resolved: false });
      } else if (item.findingOccurrences.some((occurrence) => occurrence.findingId === investigation.findingId && occurrence.observed === false)) {
        await prisma.$transaction([
          prisma.findingInvestigation.update({ where: { id: investigation.id }, data: { status: InvestigationStatus.resolved, completedAt: new Date(), conclusion: "Gerichte heranalyse bevestigt dat de bevinding verdwenen is." } }),
          prisma.repositoryFinding.update({ where: { id: investigation.findingId }, data: { status: FindingStatus.resolved, resolvedAt: new Date(), clearCount: { increment: 1 } } }),
        ]);
        if (investigation.deliveryPlan) await markFeatureDeliveryVerified(investigation.deliveryPlan.projectId, investigation.deliveryPlan.id, "projectbrain-verifier").catch(() => undefined);
        const policy = investigation.finding.projectId ? await getFindingAutomationPolicy(investigation.finding.projectId) : undefined;
        if (policy?.autoCloseResolved) await closeResolvedFindingIssue(env, investigation.findingId, "Gerichte heranalyse na de merge vond de bevinding niet meer.").catch(() => undefined);
        completed.push({ findingId: investigation.findingId, resolved: true });
      }
    }
  }
  return completed;
};

export const syncAutomaticFindingIssues = async (env: AppEnv, jobId: string) => {
  const findings = await prisma.repositoryFinding.findMany({ where: { lastAnalysisJobId: jobId, projectId: { not: null }, repositoryLinkId: { not: null }, status: { in: [FindingStatus.new, FindingStatus.regressed, FindingStatus.triaged] } }, include: { project: { include: { findingAutomationPolicy: true } }, issueLink: true } });
  const created: string[] = [];
  const counts = new Map<string, number>();
  for (const finding of findings) {
    const policy = finding.project?.findingAutomationPolicy ?? (finding.projectId ? await getFindingAutomationPolicy(finding.projectId) : undefined);
    if (!policy?.enabled || policy.issueSyncMode !== IssueSyncMode.automatic || severityRank[finding.severity] < severityRank[policy.minimumSeverity] || finding.occurrenceCount < policy.minimumOccurrences) continue;
    const projectCount = counts.get(finding.projectId!) ?? 0;
    if (projectCount >= policy.maxIssuesPerRun) continue;
    if (finding.status === FindingStatus.regressed && finding.issueLink?.state === "closed" && !policy.autoReopenRegressed) continue;
    try {
      await syncFindingIssue(env, finding.id, "system:analysis-worker");
      counts.set(finding.projectId!, projectCount + 1);
      created.push(finding.id);
    } catch (error) {
      console.warn(JSON.stringify({ event: "finding_issue_sync_failed", findingId: finding.id, code: error instanceof Error ? error.message : "FINDING_ISSUE_SYNC_FAILED" }));
    }
  }
  return created;
};
