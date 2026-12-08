export type BackendHealthStatus = {
  status: "ok";
  service: string;
  version: string;
  environment: string;
};

export type BackendSystemReadinessStatus = {
  status: "ready" | "degraded" | "blocked";
  service: string;
  dataSource: "fixture" | "database";
  environment: string;
  database: {
    required: boolean;
    reachable: boolean;
    provider: "postgresql";
    projectCount?: number;
    blueprintGraphCount?: number;
    migrationCount?: number;
    portfolioRepositoryCount?: number;
    linkedRepositoryCount?: number;
    error?: string;
  };
  checks: Array<{
    id: string;
    label: string;
    status: "pass" | "warn" | "fail" | "skip";
    detail: string;
    value?: string | number | boolean;
  }>;
  analysisWorker: {
    status: "ready" | "degraded" | "unavailable";
    activeJobId?: string;
    queuedJobs?: number;
    lastSeenAt?: string;
  };
  autonomyExecutor: {
    status: "ready" | "degraded" | "unavailable";
    connectedExecutors?: number;
    enabledProjects?: number;
    claimableProjects?: number;
    activeProjects?: number;
    pendingWorkItems?: number;
    lastSeenAt?: string;
  };
  generatedAt: string;
};
