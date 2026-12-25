import type { CanonicalLifecycle } from "@projectbrain/contracts";

export type RunnerProfileId = "checks" | "backend" | "frontend" | "security" | "browser" | "build";
export type RunnerStatisticsProfile = {
  id: RunnerProfileId; displayName: string; labels: string[]; runnerName: string | null; status: string;
  queueDepth: number | null; activeJobs: number | null; oldestQueuedSeconds: number | null; reason: string | null;
  cpuLimit: number | null; memoryLimitBytes: number | null; cpuUsed: number | null; memoryUsedBytes: number | null;
  completedJobs: number; p50WaitSeconds: number | null; p95WaitSeconds: number | null;
  p50DurationSeconds: number | null; p95DurationSeconds: number | null; lastDurationSeconds?: number | null;
};
export type RunnerStatisticsSnapshot = {
  schemaVersion: 1;
  status: "healthy" | "degraded" | "unavailable" | "not_configured";
  generatedAt: string;
  scope: "ci-fleet";
  budget: {
    cpuLimit: 8 | null; memoryLimitBytes: 17179869184 | null; activeJobLimit: 2 | null; heavyJobLimit: 1 | null;
    reservedCpu: number | null; reservedMemoryBytes: number | null; activeJobs: number | null; heavyJobs: number | null;
  };
  host: { cpuBusyPercent: number | null; loadRatio: number | null; availableMemoryBytes: number | null; cacheFreeBytes: number | null };
  profiles: RunnerStatisticsProfile[];
  window: { startAt: string | null; endAt: string | null; completedJobs: number; samples: number; coverage: "bounded" | "complete" | "unavailable" };
  history: Array<{ at: string; activeJobs: number | null; queuedJobs: number | null; cpuUsed: number | null; memoryUsedBytes: number | null }>;
};

export type GiteaRunnerStatisticsProfile = {
  id: RunnerStatisticsSnapshot["profiles"][number]["id"];
  displayName: string;
  labels: string[];
  queueDepth: number | null;
  queueObserved: number;
  activeJobsObserved: number;
  oldestQueuedSeconds: number | null;
  completedJobs: number;
  samples: number;
  p50WaitSeconds: number | null;
  p95WaitSeconds: number | null;
  p50DurationSeconds: number | null;
  p95DurationSeconds: number | null;
  lastDurationSeconds: number | null;
  window: { startAt: string | null; endAt: string | null; coverage: "bounded" | "unavailable" };
};

export type GiteaRunnerStatisticsFallback = {
  source: "gitea";
  availability: "live" | "stale" | "unavailable";
  generatedAt: string;
  runners: { observed: number; busyObserved: number; disabledObserved: number; inventoryComplete: boolean };
  jobs: {
    runningObserved: number;
    queuedObserved: number;
    dependencyBlockedObserved: number;
    queuedTotal: number | null;
    queuedCoverage: "complete" | "bounded" | "unavailable";
    unattributedObserved: { running: number; queued: number; dependencyBlocked: number; completed: number; total: number };
    unattributedCoverage: "bounded" | "unavailable";
  };
  profiles: GiteaRunnerStatisticsProfile[];
};

export type PortfolioRunnerStatistics = {
  appOps: RunnerStatisticsSnapshot;
  appOpsSource: "appops" | "not_configured";
  appOpsWarning?: string;
  giteaFallback: GiteaRunnerStatisticsFallback;
};

export type PortfolioRepositoryRecord = {
  id: string;
  owner: string;
  repository: string;
  fullName: string;
  projectId?: string;
  projectSlug?: string;
  projectName?: string;
  description?: string;
  defaultBranch: string;
  htmlUrl?: string;
  private: boolean;
  archived: boolean;
  canPush: boolean;
  status: "discovered" | "onboarded" | "excluded" | "unavailable";
  exclusionReason?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  onboardedAt?: string;
  excludedAt?: string;
};

export type PortfolioControlPlane = {
  generatedAt: string;
  /** User-specific project slugs used by the real Pinned saved view. */
  pinnedProjectIds: string[];
  execution?: { verifiedActiveProjects: number; enabledProjects: number; unconfirmedLeaseProjects: number; checkedAt: string };
  autoOnboardEnabled: boolean;
  coverage: {
    visibleRepositories: number;
    onboardedRepositories: number;
    discoveredRepositories: number;
    excludedRepositories: number;
    unavailableRepositories: number;
    coveragePercent: number;
    projects: number;
    repositoryBackedProjects: number;
    standaloneProjects: number;
    writableRepositories: number;
  };
  findings: {
    active: number;
    bySeverity: Record<"info" | "warning" | "critical", number>;
    byStatus: Record<string, number>;
    openIssues: number;
    activeInvestigations: number;
  };
  deliveries: {
    byStatus: Record<string, number>;
    awaitingApproval: number;
    active: number;
    queued: number;
    waitingExternal: number;
    mergedAwaitingVerification: number;
    completed: number;
    /** One line per project with work under way. Absent on older backends. */
    underway?: PortfolioUnderwayDelivery[];
  };
  connections?: {
    repositories: "connected" | "unavailable";
    executors: { connected: number; working: number };
    analysis: string;
    assistant: "enabled" | "disabled";
  };
  analysis: {
    workerStatus: string;
    activeJobId?: string;
    latestJob?: { id: string; status: string; progressCurrent: number; progressTotal: number; summaryText?: string; createdAt: string; completedAt?: string };
  };
  nextAction: PortfolioAction;
  priorities: PortfolioAction[];
  notifications: Array<{
    id: string;
    severity: "info" | "warning" | "critical";
    title: string;
    description: string;
    route: string;
    occurredAt: string;
  }>;
  sections?: {
    needsYou: Array<{ id: string; projectId?: string; title: string; summary: string; route: string }>;
    running: Array<{ id: string; projectId?: string; title: string; summary: string; route: string }>;
    recovering: Array<{ id: string; projectId?: string; title: string; summary: string; route: string }>;
    stalled: Array<{ id: string; projectId?: string; title: string; summary: string; route: string }>;
    atRisk: Array<{ id: string; projectId?: string; title: string; summary: string; route: string }>;
    recentlyDelivered: Array<{ id: string; projectId?: string; title: string; summary: string; route: string; updatedAt: string }>;
    releaseReady: Array<{ id: string; projectId?: string; title: string; summary: string; route: string; updatedAt: string }>;
    needsDeployment: Array<{ id: string; projectId?: string; title: string; summary: string; route: string; updatedAt: string }>;
    autonomousCoverage: { enabledProjects: number; activeProjects: number; claimableProjects: number; blockedProjects: number; stalledProjects: number };
  };
  repositories: PortfolioRepositoryRecord[];
  projects: Array<{
    id: string;
    name: string;
    health: number;
    healthStatus: string;
    lastSync: string;
    /** Last real change to the project itself, not a repository sync. Absent on older backends. */
    updatedAt?: string;
    status: string;
    activeFindingCount: number;
    /** Decisions that wait for a person. Absent on older backends. */
    attentionCount?: number;
    criticalFindingCount: number;
    warningFindingCount: number;
    regressedFindingCount: number;
    topSignal?: { id: string; title: string; message: string; severity: string; ruleCode: string; firstSeenAt: string; lastSeenAt: string; sourceCompletedAt?: string };
  }>;
};

export type PortfolioUnderwayDelivery = {
  projectId: string;
  projectName: string;
  title: string;
  status: string;
  stoppedAt?: "approval" | "execution" | "validation" | "review";
  total: number;
  route: string;
  updatedAt: string;
};

export type PortfolioAction = {
  id: string;
  projectId?: string;
  severity: "success" | "info" | "warning" | "critical";
  requiresHumanAttention: boolean;
  count: number;
  label: string;
  description: string;
  actionLabel: string;
  route: string;
};

export type PortfolioAnalysisJob = {
  id: string;
  status: "queued" | "running" | "succeeded" | "partial" | "failed" | "cancelled";
  progressCurrent: number;
  progressTotal: number;
  summaryText?: string;
  summaryJson?: { repositoryCount?: number; succeeded?: number; failed?: number; findingCount?: number };
  errorCode?: string;
  createdAt: string;
  completedAt?: string;
};

export type PortfolioAnalysisResult = {
  repositoryId: string;
  projectId?: string;
  projectSlug?: string;
  projectName?: string;
  repository: string;
  status: string;
  summary?: string;
  findingCount: number;
  errorCode?: string;
  detail?: { findings?: Array<{ severity: string; code: string; message: string }> };
};

export type PortfolioAnalysisResultPage = {
  job: PortfolioAnalysisJob;
  items: PortfolioAnalysisResult[];
  nextCursor?: string;
};

export type PortfolioReconciliation = {
  dryRun: boolean;
  candidateCount: number;
  onboardedCount: number;
  failedCount: number;
  policyCandidateCount: number;
  policyAlignedCount: number;
  policyPreservedCount: number;
  webhookCandidateCount: number;
  webhookAlignedCount: number;
  webhookFailedCount: number;
  webhookRemainingCount: number;
  candidates?: Array<{ id: string; fullName: string; accessMode: string; action: string }>;
  results?: Array<{ fullName: string; status: string; projectId?: string; repositoryId?: string; accessMode?: string; errorCode?: string }>;
};

export type RuntimeQueueState = "running" | "runnable" | "dependency-blocked" | "completed";

export type RuntimeRunner = {
  id: number;
  name: string;
  status: string;
  busy: boolean;
  disabled: boolean;
  labels: string[];
};

export type RuntimeJob = {
  id: number;
  name: string;
  repository?: string;
  branch?: string;
  status: string;
  queueState: RuntimeQueueState;
  conclusion?: string;
  runnerName?: string;
  labels?: string[];
  currentStep?: string;
  completedSteps: number;
  totalSteps: number;
  url: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
};

export type RunnerClaimDiagnosis = {
  jobId: number;
  jobName: string;
  repository?: string;
  waitSeconds: number;
  claimableWaitSeconds: number;
  state: "claimable" | "capacity-wait" | "label-blocked" | "polling-stalled" | "unknown";
  requiredLabels: string[];
  compatibleRunnerNames: string[];
  compatibleIdleRunnerNames: string[];
};

export type RunnerClaimHealth = {
  status: "healthy" | "degraded" | "stalled" | "incomplete";
  thresholdSeconds: number;
  generatedAt: string;
  oldestWaitSeconds: number;
  oldestClaimableWaitSeconds: number;
  coverage: {
    complete: boolean;
    observed: number;
    total: number | null;
  };
  runnerInventoryComplete: boolean;
  recoveryOwner: "appops-runner-fleet";
  recoveryPolicy: "controller-owned";
  counts: {
    queued: number;
    claimable: number;
    capacityWait: number;
    labelBlocked: number;
    pollingStalled: number;
    unknown: number;
  };
  jobs: RunnerClaimDiagnosis[];
};

export type AutonomyExecutorRuntime = {
  status: "idle" | "working" | "degraded" | "stale";
  instanceId: string;
  runId?: string;
  activeProjectId?: string;
  detail?: string;
  startedAt: string;
  lastSeenAt: string;
};

export type AutonomyProjectRuntime = {
  projectId: string;
  projectSlug: string;
  projectName: string;
  enabled: boolean;
  status: "off" | "waiting_roadmap" | "running" | "blocked" | "completed";
  lifecycle: CanonicalLifecycle;
  pendingWorkCount: number;
  completedWorkCount: number;
  maxWorkItemsPerRun: number;
  maxRunMinutes: number;
  activeWorkKind?: string;
  activeRunId?: string;
  leaseExpiresAt?: string;
  blockerReason?: string;
  blockerKind?: "human" | "retryable";
  retryAt?: string;
  executorStatus?: "idle" | "working" | "degraded" | "stale" | "offline";
  executorLastSeenAt?: string;
  executorRunId?: string;
  lastProgressAt?: string;
  stalled: boolean;
};

export type PortfolioRuntime = {
  availability: "live" | "stale" | "unavailable";
  runners: RuntimeRunner[];
  jobs: RuntimeJob[];
  counts: { running: number; runnable: number; dependencyBlocked: number };
  generatedAt: string;
  stateVersion: string;
  runnerStatistics?: PortfolioRunnerStatistics;
  warning?: string;
  claimHealth?: RunnerClaimHealth;
  pollAfterMs: number;
  worker?: { status: string; activeJobId?: string; detail?: string; lastSeenAt: string };
  autonomy: {
    executor?: AutonomyExecutorRuntime;
    executors?: AutonomyExecutorRuntime[];
    counts: {
      connectedExecutors: number;
      enabledProjects: number;
      claimableProjects: number;
      activeProjects: number;
      blockedProjects: number;
      waitingRoadmapProjects: number;
      pendingWorkItems: number;
      stalledProjects: number;
    };
    projects: AutonomyProjectRuntime[];
  };
};

export type GitSourceSyncResult = { projects: number; repositories: number; created: number; updated: number; archived: number; skipped: number; errors: Array<{ repository: string; code: string }> };
