import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { GiteaApiError, GiteaClient } from "../integrations/gitea/client.js";
import { getGiteaClient, getGiteaIssueClient, type LinkedRepository } from "../integrations/gitea/service.js";
import type { GiteaActionRun, GiteaContent, GiteaPullRequest } from "../integrations/gitea/types.js";
import type { PortfolioAnalysisRequest } from "../repositories/analysisJobRepository.js";
import { chooseAnalysisStrategy } from "./analysisStrategy.js";
import { closeAutomaticallyResolvedFindingIssues, finalizeFindingVerificationForJob, reconcileRepositoryFindings, syncAutomaticFindingIssues, type DetectedFinding } from "../repositories/findingRepository.js";

export const AGENT_BRANCH_PATTERN = /^(chatgpt|projectbrain|codex)\//;
const FAILED_ACTION_CONCLUSIONS = new Set(["failure", "timed_out", "startup_failure", "action_required"]);
const MAX_CURRENT_WORKFLOW_EVENT_FILES = 25;

type ActionEvidenceScope = "default_branch" | "scheduled" | "pull_request";
type ActionFailureEvidence = {
  kind: "gitea_action";
  scope: ActionEvidenceScope;
  runId: number;
  runNumber: number;
  runUrl: string;
  branch: string;
  workflow: string;
  event: string;
  status: string;
  conclusion: string;
  completedAt?: string;
  consecutiveFailures: number;
};

type ActiveWorkflowEvents = ReadonlyMap<string, ReadonlySet<string> | undefined>;

export type RepositoryAnalysisDetail = {
  repositoryId: string;
  projectId: string;
  projectSlug: string;
  repository: string;
  defaultBranch: string;
  accessMode: string;
  archived: boolean;
  private: boolean;
  branchSummary?: { total: number; protected: number; chatgptWorkBranches: number; defaultProtected: boolean };
  pullRequestSummary?: { open: number };
  actionsSummary?: { totalInspected: number; defaultBranchInspected: number; latestStatus?: string; latestConclusion?: string; latestUrl?: string; defaultLatestUrl?: string };
  findings: DetectedFinding[];
  analysisStrategy: "diff" | "targeted" | "full";
  evaluatedRuleCodes: string[];
  analyzedAt: string;
};

const errorCode = (error: unknown) => error instanceof GiteaApiError ? error.code : error instanceof Error ? error.message : "ANALYSIS_REPOSITORY_FAILED";

const runTimestamp = (run: GiteaActionRun) => {
  const parsed = Date.parse(run.completed_at ?? run.started_at ?? "");
  return Number.isNaN(parsed) ? undefined : parsed;
};

const newestFirst = (runs: GiteaActionRun[]) => [...runs].sort((left, right) => {
  // A slow older run can finish after its replacement. Execution sequence, not
  // completion time, determines whether a newer result supersedes a failure.
  if (left.run_number !== right.run_number) return right.run_number - left.run_number;
  if (left.id !== right.id) return right.id - left.id;
  const leftTimestamp = runTimestamp(left);
  const rightTimestamp = runTimestamp(right);
  return leftTimestamp !== undefined && rightTimestamp !== undefined && leftTimestamp !== rightTimestamp
    ? rightTimestamp - leftTimestamp
    : right.run_number - left.run_number;
});
const workflowFor = (run: GiteaActionRun) => run.path.split("@")[0]?.trim() || run.display_title.trim() || `workflow-${run.id}`;
const pullRequestNumberFor = (run: GiteaActionRun) => run.pull_requests?.[0]?.number ?? (Number.parseInt(/@refs\/pull\/(\d+)\//.exec(run.path)?.[1] ?? "", 10) || undefined);
const isPullRequestRun = (run: GiteaActionRun) => run.event === "pull_request" || run.event === "pull_request_target" || /@refs\/pull\//.test(run.path);
const branchFor = (run: GiteaActionRun, pullRequests: GiteaPullRequest[] = []) => {
  if (isPullRequestRun(run)) {
    const number = pullRequestNumberFor(run);
    const sourceBranch = pullRequests.find((pullRequest) => pullRequest.number === number)?.head.ref;
    if (sourceBranch) return sourceBranch;
    if (number) return `pull/${number}`;
  }
  if (run.head_branch?.trim()) return run.head_branch.trim();
  const headRef = /@refs\/heads\/(.+)$/.exec(run.path)?.[1];
  if (headRef) return headRef;
  const pullRequestNumber = pullRequestNumberFor(run);
  return pullRequests.find((pullRequest) => pullRequest.number === pullRequestNumber)?.head.ref ?? (pullRequestNumber ? `pull/${pullRequestNumber}` : "unknown");
};

const normalizeWorkflowEvent = (value: string) => {
  const normalized = value.trim().replace(/^['"]|['"]$/g, "");
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(normalized) ? normalized : undefined;
};

const stripYamlComment = (value: string) => value.replace(/\s+#.*$/, "").trim();

export const parseWorkflowTriggerEvents = (text: string): ReadonlySet<string> | undefined => {
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(?:on|["']on["'])\s*:\s*(.*)$/.exec(lines[index] ?? "");
    if (!match) continue;
    const inline = stripYamlComment(match[1] ?? "");
    if (inline) {
      if (inline.startsWith("[") && inline.endsWith("]")) {
        const events = inline.slice(1, -1).split(",").map(normalizeWorkflowEvent).filter((event): event is string => Boolean(event));
        return events.length > 0 ? new Set(events) : undefined;
      }
      const event = normalizeWorkflowEvent(inline);
      return event ? new Set([event]) : undefined;
    }

    const events = new Set<string>();
    let eventIndent: number | undefined;
    for (let childIndex = index + 1; childIndex < lines.length; childIndex += 1) {
      const raw = lines[childIndex] ?? "";
      if (!raw.trim() || raw.trimStart().startsWith("#")) continue;
      const indent = raw.match(/^\s*/)?.[0].length ?? 0;
      if (indent === 0) break;
      if (eventIndent === undefined) eventIndent = indent;
      if (indent !== eventIndent) continue;
      const child = stripYamlComment(raw.trim());
      const key = /^(?:["']?([A-Za-z_][A-Za-z0-9_-]*)["']?)\s*:/.exec(child)?.[1]
        ?? /^-\s*(?:["']?([A-Za-z_][A-Za-z0-9_-]*)["']?)$/.exec(child)?.[1];
      const event = key ? normalizeWorkflowEvent(key) : undefined;
      if (!event) return undefined;
      events.add(event);
    }
    return events.size > 0 ? events : undefined;
  }
  return undefined;
};

const workflowContentText = (content: GiteaContent | GiteaContent[]) => {
  if (Array.isArray(content) || content.type !== "file" || typeof content.content !== "string") return undefined;
  try {
    if (content.encoding === "base64") return Buffer.from(content.content.replace(/\s/g, ""), "base64").toString("utf8");
    if (!content.encoding || content.encoding === "utf8" || content.encoding === "utf-8") return content.content;
  } catch {
    return undefined;
  }
  return undefined;
};

// Parsed workflow triggers keyed by the Git blob sha of the workflow file. The
// sha is a content hash, so an unchanged workflow is never fetched again; the
// cache holds only small event sets and is bounded.
const WORKFLOW_EVENT_CACHE_LIMIT = 2_000;
const workflowEventsByBlobSha = new Map<string, ReadonlySet<string> | undefined>();
const rememberWorkflowEvents = (sha: string, events: ReadonlySet<string> | undefined) => {
  if (workflowEventsByBlobSha.size >= WORKFLOW_EVENT_CACHE_LIMIT) {
    const oldest = workflowEventsByBlobSha.keys().next().value;
    if (oldest !== undefined) workflowEventsByBlobSha.delete(oldest);
  }
  workflowEventsByBlobSha.set(sha, events);
};
export const clearWorkflowEventCache = () => workflowEventsByBlobSha.clear();

export const loadActiveWorkflowEvents = async (
  client: GiteaClient,
  owner: string,
  repository: string,
  defaultBranch: string,
  workflowContents: GiteaContent | GiteaContent[],
): Promise<Map<string, ReadonlySet<string> | undefined> | undefined> => {
  const entries = (Array.isArray(workflowContents) ? workflowContents : [workflowContents])
    .filter((entry) => entry.type === "file" && /\.ya?ml$/i.test(entry.name));
  if (entries.length > MAX_CURRENT_WORKFLOW_EVENT_FILES) return undefined;
  const active = new Map<string, ReadonlySet<string> | undefined>();
  for (const entry of entries) {
    if (entry.sha && workflowEventsByBlobSha.has(entry.sha)) {
      active.set(entry.name, workflowEventsByBlobSha.get(entry.sha));
      continue;
    }
    try {
      const current = await client.getContents(owner, repository, entry.path, defaultBranch);
      const text = workflowContentText(current);
      const events = text === undefined ? undefined : parseWorkflowTriggerEvents(text);
      active.set(entry.name, events);
      // Only a successfully read file is cached; read errors are retried.
      if (entry.sha && text !== undefined) rememberWorkflowEvents(entry.sha, events);
    } catch {
      active.set(entry.name, undefined);
    }
  }
  return active;
};

const actionEvidence = (
  run: GiteaActionRun,
  scope: ActionEvidenceScope,
  branch: string,
  consecutiveFailures: number,
): ActionFailureEvidence => ({
  kind: "gitea_action",
  scope,
  runId: run.id,
  runNumber: run.run_number,
  runUrl: run.html_url,
  branch,
  workflow: workflowFor(run),
  event: run.event,
  status: run.status,
  conclusion: run.conclusion ?? "unknown",
  ...(run.completed_at ? { completedAt: run.completed_at } : {}),
  consecutiveFailures,
});

const latestCompletedByWorkflow = (runs: GiteaActionRun[]) => {
  const grouped = new Map<string, GiteaActionRun[]>();
  for (const run of newestFirst(runs).filter((candidate) => Boolean(candidate.conclusion))) {
    // Scheduled and ordinary runs are independent signals: a push cannot hide
    // a broken scheduled job or count toward its repeated-failure threshold.
    const group = `${run.event === "schedule" ? "scheduled" : "default"}:${workflowFor(run)}`;
    grouped.set(group, [...(grouped.get(group) ?? []), run]);
  }
  return grouped;
};

const consecutiveFailuresFor = (runs: GiteaActionRun[]) => {
  let count = 0;
  for (const run of runs) {
    if (!run.conclusion || !FAILED_ACTION_CONCLUSIONS.has(run.conclusion)) break;
    count += 1;
  }
  return count;
};

export const classifyActionFindings = (input: {
  defaultBranch: string;
  defaultBranchRuns: GiteaActionRun[];
  recentRuns: GiteaActionRun[];
  openPullRequests: GiteaPullRequest[];
  activeWorkflows?: string[];
  activeWorkflowEvents?: ActiveWorkflowEvents;
}): DetectedFinding[] => {
  const findings: DetectedFinding[] = [];
  const activeWorkflows = input.activeWorkflows ? new Set(input.activeWorkflows) : undefined;
  const workflowIsActive = (run: GiteaActionRun) => {
    const workflow = workflowFor(run);
    if (input.activeWorkflowEvents) {
      if (!input.activeWorkflowEvents.has(workflow)) return false;
      const events = input.activeWorkflowEvents.get(workflow);
      return events === undefined || events.has(run.event);
    }
    return !activeWorkflows || activeWorkflows.has(workflow);
  };
  const defaultBranchRuns = input.defaultBranchRuns.filter((run) => !isPullRequestRun(run) && branchFor(run) === input.defaultBranch && workflowIsActive(run));
  const defaultBranchIsAgentBranch = AGENT_BRANCH_PATTERN.test(input.defaultBranch);
  if (defaultBranchIsAgentBranch) {
    findings.push({
      severity: "warning",
      code: "DEFAULT_BRANCH_IS_AGENT_BRANCH",
      subject: input.defaultBranch,
      message: `Standaardbranch ${input.defaultBranch} is een tijdelijke agentbranch en moet naar een duurzame branch worden teruggezet.`,
      evidence: { kind: "repository_configuration", scope: "default_branch", branch: input.defaultBranch },
    });
  } else if (defaultBranchRuns.length === 0) {
    findings.push({
      severity: "warning",
      code: "DEFAULT_BRANCH_CI_ABSENT",
      subject: input.defaultBranch,
      message: `Er is geen Gitea Actions-run gevonden voor standaardbranch ${input.defaultBranch}.`,
      evidence: { kind: "gitea_action", scope: "default_branch", branch: input.defaultBranch },
    });
  } else {
    for (const runs of latestCompletedByWorkflow(defaultBranchRuns).values()) {
      const latest = runs[0];
      if (!latest?.conclusion || !FAILED_ACTION_CONCLUSIONS.has(latest.conclusion)) continue;
      const workflow = workflowFor(latest);
      const consecutiveFailures = consecutiveFailuresFor(runs);
      const scheduled = latest.event === "schedule";
      findings.push({
        severity: scheduled ? (consecutiveFailures >= 3 ? "critical" : "warning") : "critical",
        code: scheduled ? "SCHEDULED_ACTION_FAILED" : "DEFAULT_BRANCH_ACTION_FAILED",
        subject: `${scheduled ? "schedule" : "default"}:${workflow}`,
        message: scheduled
          ? `Geplande workflow ${workflow} faalde ${consecutiveFailures} keer na elkaar op ${input.defaultBranch}.`
          : `Workflow ${workflow} faalde op standaardbranch ${input.defaultBranch}.`,
        evidence: actionEvidence(latest, scheduled ? "scheduled" : "default_branch", input.defaultBranch, consecutiveFailures),
      });
    }
  }

  const openPullRequestNumbers = new Set(input.openPullRequests.map((pullRequest) => pullRequest.number));
  const openPullRequestBranches = new Set(input.openPullRequests.map((pullRequest) => pullRequest.head.ref));
  const topicGroups = new Map<string, GiteaActionRun[]>();
  for (const run of newestFirst(input.recentRuns)) {
    if (!workflowIsActive(run)) continue;
    const branch = branchFor(run, input.openPullRequests);
    if (branch === input.defaultBranch && !isPullRequestRun(run)) continue;
    const pullRequestNumber = pullRequestNumberFor(run);
    const isOpenPullRequest = isPullRequestRun(run)
      ? (pullRequestNumber ? openPullRequestNumbers.has(pullRequestNumber) : openPullRequestBranches.has(branch))
      : openPullRequestBranches.has(branch);
    if (!isOpenPullRequest || (!isPullRequestRun(run) && AGENT_BRANCH_PATTERN.test(branch))) continue;
    const subject = `pr:${pullRequestNumber ?? branch}:${workflowFor(run)}`;
    topicGroups.set(subject, [...(topicGroups.get(subject) ?? []), run]);
  }
  for (const [subject, runs] of topicGroups) {
    const completedRuns = newestFirst(runs).filter((run) => Boolean(run.conclusion));
    const latest = completedRuns[0];
    if (!latest?.conclusion || !FAILED_ACTION_CONCLUSIONS.has(latest.conclusion)) continue;
    const branch = branchFor(latest, input.openPullRequests);
    findings.push({
      severity: "info",
      code: "TOPIC_BRANCH_ACTION_FAILED",
      subject,
      message: `Workflow ${workflowFor(latest)} faalde voor de open pull request vanaf ${branch}.`,
      evidence: actionEvidence(latest, "pull_request", branch, consecutiveFailuresFor(completedRuns)),
    });
  }

  const priority = (finding: DetectedFinding) => finding.code === "DEFAULT_BRANCH_ACTION_FAILED" ? 0 : finding.code === "SCHEDULED_ACTION_FAILED" ? 1 : finding.code === "DEFAULT_BRANCH_IS_AGENT_BRANCH" ? 2 : finding.code === "DEFAULT_BRANCH_CI_ABSENT" ? 3 : 4;
  return findings.sort((left, right) => priority(left) - priority(right));
};

export const analyzeLinkedRepository = async (
  env: AppEnv,
  link: LinkedRepository,
  request: PortfolioAnalysisRequest,
  clientOverride?: GiteaClient,
): Promise<RepositoryAnalysisDetail> => {
  const client = clientOverride ?? getGiteaClient(env);
  const strategy = request.strategy ?? chooseAnalysisStrategy({ changedPaths: request.changedPaths }).strategy;
  const includeBranches = strategy === "diff" ? false : request.includeBranches;
  const includePullRequests = strategy === "diff" ? request.includePullRequests : request.includePullRequests;
  const includeActions = strategy === "diff" ? false : request.includeActions;
  const repository = await client.getRepository(link.owner, link.repository);
  const [branches, pullRequests, defaultBranchActionRuns, workflowContents, writeRepository] = await Promise.all([
    includeBranches ? client.listBranches(link.owner, link.repository) : Promise.resolve(undefined),
    includePullRequests
      ? client.listPullRequests(link.owner, link.repository, "open").catch((error: unknown) => {
        if (error instanceof GiteaApiError && error.status === 404) return [];
        throw error;
      })
      : Promise.resolve(undefined),
    includeActions ? client.listActionRuns(link.owner, link.repository, { branch: repository.default_branch, limit: 30 }) : Promise.resolve(undefined),
    includeActions
      ? client.getContents(link.owner, link.repository, ".gitea/workflows", repository.default_branch).catch((error: unknown) => {
        if (error instanceof GiteaApiError && error.status === 404) return [];
        throw error;
      })
      : Promise.resolve(undefined),
    link.accessMode === "read_write" && !clientOverride && env.PROJECTBRAIN_GITEA_WRITE_TOKEN && (!repository.permissions?.push && !repository.permissions?.admin)
      ? getGiteaIssueClient(env).getRepository(link.owner, link.repository).catch((error: unknown) => {
        if (error instanceof GiteaApiError && [401, 403, 404].includes(error.status)) return { ...repository, permissions: { ...repository.permissions, push: false, admin: false } };
        throw error;
      })
      : Promise.resolve(repository),
  ]);
  const recentActionRuns = includeActions && pullRequests?.length
    ? await client.listActionRuns(link.owner, link.repository, { limit: 50 })
    : defaultBranchActionRuns;
  const findings: DetectedFinding[] = [];
  const evaluatedRuleCodes = ["REPOSITORY_ARCHIVED"];
  const activeWorkflows = workflowContents
    ? (Array.isArray(workflowContents) ? workflowContents : [workflowContents])
      .filter((entry) => entry.type === "file" && /\.ya?ml$/i.test(entry.name))
      .map((entry) => entry.name)
    : undefined;
  const activeWorkflowEvents = workflowContents
    ? await loadActiveWorkflowEvents(client, link.owner, link.repository, repository.default_branch, workflowContents)
    : undefined;
  const defaultBranch = branches?.find((branch) => branch.name === repository.default_branch);
  if (branches) {
    evaluatedRuleCodes.push("REPOSITORY_EMPTY", "BRANCH_SPRAWL");
    if (branches.length) evaluatedRuleCodes.push("DEFAULT_BRANCH_UNPROTECTED");
  }
  if (pullRequests) evaluatedRuleCodes.push("OPEN_PR_BACKLOG");
  if (repository.archived) findings.push({ severity: "info", code: "REPOSITORY_ARCHIVED", message: "Repository is gearchiveerd." });
  if (branches?.length === 0) findings.push({ severity: "info", code: "REPOSITORY_EMPTY", message: "Repository bevat nog geen commit of branch." });
  else if (branches && !defaultBranch?.protected) findings.push({ severity: "warning", code: "DEFAULT_BRANCH_UNPROTECTED", message: `Standaardbranch ${repository.default_branch} is niet beschermd.` });
  if (branches && branches.length > 25) findings.push({ severity: "warning", code: "BRANCH_SPRAWL", message: `Repository bevat ${branches.length} branches.` });
  if (pullRequests && pullRequests.length > 10) findings.push({ severity: "warning", code: "OPEN_PR_BACKLOG", message: `Repository bevat ${pullRequests.length} open pull requests.` });
  const hasRepositoryContent = branches ? branches.length > 0 : Boolean(defaultBranchActionRuns?.workflow_runs.length);
  if (includeActions && !repository.archived && hasRepositoryContent) {
    evaluatedRuleCodes.push("DEFAULT_BRANCH_ACTION_FAILED", "SCHEDULED_ACTION_FAILED", "DEFAULT_BRANCH_IS_AGENT_BRANCH", "DEFAULT_BRANCH_CI_ABSENT");
    if (pullRequests) evaluatedRuleCodes.push("TOPIC_BRANCH_ACTION_FAILED", "LATEST_ACTION_FAILED");
    findings.push(...classifyActionFindings({
      defaultBranch: repository.default_branch,
      defaultBranchRuns: defaultBranchActionRuns?.workflow_runs ?? [],
      recentRuns: recentActionRuns?.workflow_runs ?? [],
      openPullRequests: pullRequests ?? [],
      activeWorkflows,
      activeWorkflowEvents,
    }));
  }
  if (link.accessMode === "read_write" && writeRepository.permissions) evaluatedRuleCodes.push("WRITE_CAPABILITY_DRIFT");
  if (link.accessMode === "read_write" && writeRepository.permissions && !writeRepository.permissions.push && !writeRepository.permissions.admin) findings.push({ severity: "critical", code: "WRITE_CAPABILITY_DRIFT", message: "ProjectBrain verwacht schrijftoegang, maar Gitea rapporteert geen pushrecht." });

  const latestRun = recentActionRuns ? newestFirst(recentActionRuns.workflow_runs)[0] : undefined;
  const defaultLatestRun = defaultBranchActionRuns ? newestFirst(defaultBranchActionRuns.workflow_runs.filter((run) => !isPullRequestRun(run) && branchFor(run) === repository.default_branch))[0] : undefined;

  return {
    repositoryId: link.id,
    projectId: link.projectId,
    projectSlug: link.projectSlug,
    repository: link.fullName,
    defaultBranch: repository.default_branch,
    accessMode: link.accessMode,
    archived: repository.archived,
    private: repository.private,
    ...(branches ? { branchSummary: { total: branches.length, protected: branches.filter((branch) => branch.protected).length, chatgptWorkBranches: branches.filter((branch) => AGENT_BRANCH_PATTERN.test(branch.name)).length, defaultProtected: Boolean(defaultBranch?.protected) } } : {}),
    ...(pullRequests ? { pullRequestSummary: { open: pullRequests.length } } : {}),
    ...(recentActionRuns && defaultBranchActionRuns ? { actionsSummary: { totalInspected: recentActionRuns.workflow_runs.length, defaultBranchInspected: defaultBranchActionRuns.workflow_runs.length, latestStatus: latestRun?.status, latestConclusion: latestRun?.conclusion, latestUrl: latestRun?.html_url, defaultLatestUrl: defaultLatestRun?.html_url } } : {}),
    findings,
    analysisStrategy: strategy,
    evaluatedRuleCodes,
    analyzedAt: new Date().toISOString(),
  };
};

const asRequest = (value: unknown): PortfolioAnalysisRequest => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("ANALYSIS_REQUEST_INVALID");
  const request = value as Record<string, unknown>;
  return {
    projectIds: Array.isArray(request.projectIds) ? request.projectIds.filter((item): item is string => typeof item === "string") : [],
    repositoryIds: Array.isArray(request.repositoryIds) ? request.repositoryIds.filter((item): item is string => typeof item === "string") : [],
    includeBranches: request.includeBranches !== false,
    includePullRequests: request.includePullRequests !== false,
    includeActions: request.includeActions !== false,
    changedPaths: Array.isArray(request.changedPaths) ? request.changedPaths.filter((item): item is string => typeof item === "string") : [],
    ...(request.strategy === "diff" || request.strategy === "targeted" || request.strategy === "full" ? { strategy: request.strategy } : {}),
    ...(typeof request.strategyReason === "string" ? { strategyReason: request.strategyReason } : {}),
  };
};

const loadJob = (jobId: string) => prisma.analysisJob.findUnique({
  where: { id: jobId },
  include: {
    items: {
      orderBy: { sequence: "asc" },
    },
  },
});

const linkedRepositoryFromRow = (row: NonNullable<Awaited<ReturnType<typeof loadJob>>>["items"][number]): LinkedRepository => ({
  id: row.repositoryLinkId ?? `gitea:${row.owner}/${row.repository}`,
  projectId: row.projectId ?? "",
  projectSlug: row.projectSlug ?? "gitea-all",
  projectName: row.projectName ?? "Gitea portfolio",
  owner: row.owner,
  repository: row.repository,
  fullName: `${row.owner}/${row.repository}`,
  defaultBranch: row.defaultBranch,
  accessMode: row.accessMode,
  role: "other",
  isPrimary: false,
  syncStatus: "ready",
});

const runWithConcurrency = async <T>(items: T[], concurrency: number, operation: (item: T) => Promise<void>) => {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor++];
      await operation(item);
    }
  }));
};

export const executeAnalysisJob = async (
  env: AppEnv,
  jobId: string,
  options: { repositoryConcurrency: number; batchSize: number; timeoutSeconds: number },
) => {
  const job = await loadJob(jobId);
  if (!job) throw new Error("ANALYSIS_JOB_NOT_FOUND");
  const request = asRequest(job.requestJson);
  const deadline = Date.now() + options.timeoutSeconds * 1000;
  let failed = 0;
  let findingCount = 0;

  const pending = job.items.filter((item) => item.status === "pending" || item.status === "running");
  for (let offset = 0; offset < pending.length; offset += options.batchSize) {
    const current = await prisma.analysisJob.findUnique({ where: { id: jobId }, select: { cancelRequestedAt: true } });
    if (current?.cancelRequestedAt) break;
    if (Date.now() >= deadline) throw new Error("ANALYSIS_JOB_TIMEOUT");
    const batch = pending.slice(offset, offset + options.batchSize);
    await runWithConcurrency(batch, options.repositoryConcurrency, async (row) => {
      const state = await prisma.analysisJob.findUnique({ where: { id: jobId }, select: { cancelRequestedAt: true } });
      if (state?.cancelRequestedAt || Date.now() >= deadline) return;
      const startedAt = new Date();
      await prisma.analysisJobItem.update({ where: { id: row.id }, data: { status: "running", startedAt } });
      try {
        const detail = await analyzeLinkedRepository(env, linkedRepositoryFromRow(row), request);
        await reconcileRepositoryFindings({
          jobId,
          analysisJobItemId: row.id,
          projectId: row.projectId ?? undefined,
          repositoryLinkId: row.repositoryLinkId ?? undefined,
          owner: row.owner,
          repository: row.repository,
          defaultBranch: detail.defaultBranch,
          findings: detail.findings,
          evaluatedRuleCodes: detail.evaluatedRuleCodes,
        });
        findingCount += detail.findings.length;
        const completedAt = new Date();
        // Item result, repository link state and job progress commit together:
        // one round trip and one fsync instead of three.
        await prisma.$transaction([
          prisma.analysisJobItem.update({ where: { id: row.id }, data: {
            status: "succeeded",
            summary: `${detail.repository}: ${detail.findings.length} bevinding(en)`,
            detailJson: detail as never,
            findingCount: detail.findings.length,
            completedAt,
          } }),
          ...(row.repositoryLinkId ? [prisma.giteaRepositoryLink.update({
            where: { id: row.repositoryLinkId },
            data: { defaultBranch: detail.defaultBranch, syncStatus: "ready", lastSyncAt: completedAt, lastVerifiedAt: completedAt },
          })] : []),
          prisma.analysisJob.update({ where: { id: jobId }, data: { progressCurrent: { increment: 1 }, heartbeatAt: completedAt } }),
        ]);
      } catch (error) {
        failed += 1;
        const completedAt = new Date();
        await prisma.$transaction([
          prisma.analysisJobItem.update({ where: { id: row.id }, data: {
            status: "failed",
            summary: `${row.owner}/${row.repository}: analyse mislukt`,
            errorCode: errorCode(error),
            completedAt,
          } }),
          prisma.analysisJob.update({ where: { id: jobId }, data: { progressCurrent: { increment: 1 }, heartbeatAt: completedAt } }),
        ]);
        if (row.repositoryLinkId) {
          await prisma.giteaRepositoryLink.update({
            where: { id: row.repositoryLinkId },
            data: { syncStatus: "degraded", lastSyncAt: completedAt },
          }).catch(() => undefined);
        }
      }
    });
  }

  const final = await prisma.analysisJob.findUnique({ where: { id: jobId }, select: { cancelRequestedAt: true, progressCurrent: true, progressTotal: true } });
  const cancelled = Boolean(final?.cancelRequestedAt);
  const now = new Date();
  if (cancelled) {
    await prisma.$transaction([
      prisma.analysisJobItem.updateMany({ where: { jobId, status: { in: ["pending", "running"] } }, data: { status: "cancelled", completedAt: now } }),
      prisma.analysisJob.update({ where: { id: jobId }, data: { status: "cancelled", completedAt: now, activeDedupeKey: null, summaryText: `Analyse geannuleerd na ${final?.progressCurrent ?? job.progressCurrent} van ${final?.progressTotal ?? job.progressTotal} repositories.` } }),
    ]);
    return;
  }

  const counts = await prisma.analysisJobItem.groupBy({ by: ["status"], where: { jobId }, _count: { _all: true }, _sum: { findingCount: true } });
  const succeeded = counts.find((entry) => entry.status === "succeeded")?._count._all ?? 0;
  failed = counts.find((entry) => entry.status === "failed")?._count._all ?? failed;
  findingCount = counts.reduce((total, entry) => total + (entry._sum.findingCount ?? 0), 0);
  const summary = { repositoryCount: job.progressTotal, succeeded, failed, findingCount };
  const status = failed === 0 ? "succeeded" : succeeded === 0 ? "failed" : "partial";
  await prisma.analysisJob.update({ where: { id: jobId }, data: {
    status,
    progressCurrent: job.progressTotal,
    summaryText: `${succeeded} repositories geanalyseerd, ${failed} mislukt, ${findingCount} bevindingen.`,
    summaryJson: summary as never,
    errorCode: status === "failed" ? "ANALYSIS_ALL_REPOSITORIES_FAILED" : status === "partial" ? "ANALYSIS_PARTIAL_FAILURE" : undefined,
    completedAt: now,
    heartbeatAt: now,
    activeDedupeKey: null,
  } });
  await closeAutomaticallyResolvedFindingIssues(env);
  await syncAutomaticFindingIssues(env, jobId);
  await finalizeFindingVerificationForJob(env, jobId);
};

export const claimNextAnalysisJob = async () => {
  const candidate = await prisma.analysisJob.findFirst({ where: { status: "queued" }, orderBy: { queuedAt: "asc" }, select: { id: true } });
  if (!candidate) return undefined;
  const claimed = await prisma.analysisJob.updateMany({ where: { id: candidate.id, status: "queued" }, data: { status: "running", startedAt: new Date(), heartbeatAt: new Date() } });
  return claimed.count === 1 ? candidate.id : undefined;
};

export const recoverStaleAnalysisJobs = async (staleBefore: Date) => {
  const stale = await prisma.analysisJob.findMany({ where: { status: "running", OR: [{ heartbeatAt: null }, { heartbeatAt: { lt: staleBefore } }] }, select: { id: true } });
  if (!stale.length) return 0;
  const ids = stale.map((job) => job.id);
  await prisma.$transaction([
    prisma.analysisJobItem.updateMany({ where: { jobId: { in: ids }, status: "running" }, data: { status: "pending", startedAt: null } }),
    prisma.analysisJob.updateMany({ where: { id: { in: ids } }, data: { status: "queued", startedAt: null, heartbeatAt: null, errorCode: "ANALYSIS_WORKER_RECOVERED" } }),
  ]);
  return ids.length;
};

export const deleteExpiredAnalysisJobs = async () => prisma.analysisJob.deleteMany({ where: { status: { in: ["succeeded", "partial", "failed", "cancelled"] }, expiresAt: { lt: new Date() } } });
