import { createHash } from "node:crypto";
import type { AppEnv } from "../config/env.js";
import { getGiteaClient } from "../integrations/gitea/service.js";
import type { GiteaActionJob, GiteaActionRunner } from "../integrations/gitea/types.js";
import { hasCompatibleIdleRunner } from "./runnerCompatibility.js";

const RUNNING_JOB_STATUSES = new Set(["in_progress", "running"]);
const RUNNABLE_JOB_STATUSES = new Set(["queued"]);
const DEPENDENCY_BLOCKED_JOB_STATUSES = new Set(["pending", "waiting", "requested"]);
const ACTIVE_JOB_STATUSES = new Set([...RUNNING_JOB_STATUSES, ...RUNNABLE_JOB_STATUSES, ...DEPENDENCY_BLOCKED_JOB_STATUSES]);
const ZERO_DATE_PREFIX = "1970-01-01";
const FRESH_CACHE_MS = 15_000;
const ERROR_CACHE_MS = 30_000;
const MAX_HEALTH_SAMPLE_GAP_MS = 45_000;
const RUNNABLE_JOB_PAGE_LIMIT = 50;
const MAX_RUNNABLE_JOB_PAGES = 10;

export type CompactRunner = {
  id: number;
  name: string;
  status: string;
  busy: boolean;
  disabled: boolean;
  labels: string[];
};

export type CompactRunnerJob = {
  id: number;
  runId: number;
  runAttempt: number;
  name: string;
  repository?: string;
  branch?: string;
  status: string;
  queueState: "running" | "runnable" | "dependency-blocked" | "completed";
  conclusion?: string;
  runnerId?: number;
  runnerName?: string;
  labels: string[];
  currentStep?: string;
  completedSteps: number;
  totalSteps: number;
  url: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  runnableObservedSince?: string;
  claimableObservedSince?: string;
};

export type RunnableJobScan = {
  complete: boolean;
  observed: number;
  total: number | null;
};

export type GiteaRuntimeSnapshot = {
  availability: "live" | "stale" | "unavailable";
  runners: CompactRunner[];
  jobs: CompactRunnerJob[];
  counts: {
    running: number;
    runnable: number;
    dependencyBlocked: number;
  };
  runnableJobScan: RunnableJobScan;
  runnerInventoryComplete: boolean;
  generatedAt: string;
  stateVersion: string;
  warning?: string;
};

const runtimeJobTimestamp = (job: Pick<CompactRunnerJob, "queueState" | "createdAt" | "startedAt">) => {
  const value = job.queueState === "running" ? job.startedAt ?? job.createdAt : job.createdAt;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Number.MAX_SAFE_INTEGER;
};

export const prioritizeRuntimeJobs = <T extends Pick<CompactRunnerJob, "id" | "queueState" | "createdAt" | "startedAt">>(jobs: T[]): T[] => {
  const rank = { running: 0, runnable: 1, "dependency-blocked": 2, completed: 3 };
  return [...jobs].sort((a, b) => {
    const rankDifference = rank[a.queueState] - rank[b.queueState];
    if (rankDifference) return rankDifference;
    const timeDifference = runtimeJobTimestamp(a) - runtimeJobTimestamp(b);
    if (a.queueState === "runnable") return timeDifference || a.id - b.id;
    return a.queueState === "completed"
      ? (timeDifference ? -timeDifference : b.id - a.id)
      : (timeDifference || b.id - a.id);
  });
};

type RuntimeClient = Pick<ReturnType<typeof getGiteaClient>, "listUserActionRunners" | "listUserActionJobs">;

type RunnableJobScanResult = {
  jobs: GiteaActionJob[];
  totalCount: number | null;
  complete: boolean;
  warning?: string;
};

const scanRunnableJobs = async (client: RuntimeClient): Promise<RunnableJobScanResult> => {
  const firstPage = await client.listUserActionJobs({ status: "queued", limit: RUNNABLE_JOB_PAGE_LIMIT, page: 1 });
  const totalCount = Number.isSafeInteger(firstPage.total_count) && firstPage.total_count >= 0 ? firstPage.total_count : null;
  const jobs = new Map(firstPage.jobs.map((job) => [job.id, job]));
  let consistent = totalCount !== null
    && firstPage.jobs.length === Math.min(totalCount, RUNNABLE_JOB_PAGE_LIMIT)
    && jobs.size === firstPage.jobs.length;
  let warning: string | undefined = totalCount === null ? "Gitea returned an invalid queued-job total." : undefined;

  if (totalCount !== null && totalCount > 0 && firstPage.jobs.length === 0) {
    consistent = false;
    warning = "Gitea returned an empty queued-job page while reporting queued jobs.";
  }

  const pageCount = totalCount === null ? 1 : Math.min(MAX_RUNNABLE_JOB_PAGES, Math.ceil(totalCount / RUNNABLE_JOB_PAGE_LIMIT));
  for (let page = 2; totalCount !== null && page <= pageCount && jobs.size < totalCount; page += 1) {
    let response;
    try {
      response = await client.listUserActionJobs({ status: "queued", limit: RUNNABLE_JOB_PAGE_LIMIT, page });
    } catch (error) {
      warning = error instanceof Error ? error.message : "A queued-job page could not be read.";
      consistent = false;
      break;
    }
    const expectedPageSize = Math.min(RUNNABLE_JOB_PAGE_LIMIT, totalCount - ((page - 1) * RUNNABLE_JOB_PAGE_LIMIT));
    if (response.total_count !== totalCount || response.jobs.length !== expectedPageSize) consistent = false;
    for (const job of response.jobs) {
      if (jobs.has(job.id)) consistent = false;
      jobs.set(job.id, job);
    }
  }

  const complete = totalCount !== null
    && consistent
    && totalCount <= RUNNABLE_JOB_PAGE_LIMIT * MAX_RUNNABLE_JOB_PAGES
    && jobs.size === totalCount;
  return { jobs: [...jobs.values()], totalCount, complete, ...(warning ? { warning } : {}) };
};

const validDate = (value?: string) => value && !value.startsWith(ZERO_DATE_PREFIX) ? value : undefined;

const queueStateFor = (status: string): CompactRunnerJob["queueState"] => {
  if (RUNNING_JOB_STATUSES.has(status)) return "running";
  if (RUNNABLE_JOB_STATUSES.has(status)) return "runnable";
  if (DEPENDENCY_BLOCKED_JOB_STATUSES.has(status)) return "dependency-blocked";
  return "completed";
};

export const repositoryFromActionJob = (job: Pick<GiteaActionJob, "html_url">): string | undefined => {
  try {
    const segments = new URL(job.html_url).pathname.split("/").filter(Boolean);
    const actionsIndex = segments.lastIndexOf("actions");
    if (actionsIndex < 2) return undefined;
    return `${decodeURIComponent(segments[actionsIndex - 2])}/${decodeURIComponent(segments[actionsIndex - 1])}`;
  } catch {
    return undefined;
  }
};

const compactRunner = (runner: GiteaActionRunner): CompactRunner => ({
  id: runner.id,
  name: runner.name,
  status: runner.status,
  busy: runner.busy,
  disabled: runner.disabled,
  labels: runner.labels.map((label) => label.name).filter(Boolean),
});

const compactJob = (job: GiteaActionJob): CompactRunnerJob => {
  const currentStep = job.steps.find((step) => ACTIVE_JOB_STATUSES.has(step.status))
    ?? [...job.steps].reverse().find((step) => step.conclusion === "failure")
    ?? [...job.steps].reverse().find((step) => step.status === "completed");
  return {
    id: job.id,
    runId: job.run_id,
    runAttempt: Number.isSafeInteger(job.run_attempt) && job.run_attempt > 0 ? job.run_attempt : 1,
    name: job.name,
    repository: repositoryFromActionJob(job),
    branch: job.head_branch,
    status: job.status,
    queueState: queueStateFor(job.status),
    conclusion: job.conclusion,
    runnerId: job.runner_id || undefined,
    runnerName: job.runner_name,
    labels: job.labels,
    currentStep: currentStep?.name,
    completedSteps: job.steps.filter((step) => step.status === "completed").length,
    totalSteps: job.steps.length,
    url: job.html_url,
    createdAt: job.created_at,
    startedAt: validDate(job.started_at),
    completedAt: validDate(job.completed_at),
  };
};

export const compactGiteaRuntime = (
  runners: GiteaActionRunner[],
  jobs: GiteaActionJob[],
  generatedAt: string,
  exactCounts?: GiteaRuntimeSnapshot["counts"],
  runnableJobScan?: RunnableJobScan,
  runnerInventoryComplete = true,
  previousSnapshot?: GiteaRuntimeSnapshot,
): GiteaRuntimeSnapshot => {
  const allCompactJobs = jobs.map(compactJob);
  const compactJobs = [
    ...prioritizeRuntimeJobs(allCompactJobs.filter((job) => job.queueState !== "completed")),
    ...allCompactJobs
      .filter((job) => job.queueState === "completed")
      .sort((left, right) => right.id - left.id)
      .slice(0, 10),
  ];
  const runnerMap = new Map(runners.map((runner) => [runner.id, compactRunner(runner)]));
  for (const job of compactJobs) {
    if (!job.runnerId || !job.runnerName || runnerMap.has(job.runnerId) || !ACTIVE_JOB_STATUSES.has(job.status)) continue;
    runnerMap.set(job.runnerId, {
      id: job.runnerId,
      name: job.runnerName,
      status: "observed",
      busy: true,
      disabled: false,
      labels: job.labels,
    });
  }
  const counts = exactCounts ?? {
    running: compactJobs.filter((job) => job.queueState === "running").length,
    runnable: compactJobs.filter((job) => job.queueState === "runnable").length,
    dependencyBlocked: compactJobs.filter((job) => job.queueState === "dependency-blocked").length,
  };
  const scan = runnableJobScan ?? {
    complete: true,
    observed: compactJobs.filter((job) => job.queueState === "runnable").length,
    total: counts.runnable,
  };
  const snapshotTime = Date.parse(generatedAt);
  const previousTime = previousSnapshot ? Date.parse(previousSnapshot.generatedAt) : Number.NaN;
  const sampleGap = snapshotTime - previousTime;
  const canCarryRunnableObservation = Boolean(
    scan.complete
    && previousSnapshot?.availability === "live"
    && previousSnapshot.runnableJobScan.complete
    && Number.isFinite(sampleGap)
    && sampleGap >= 0
    && sampleGap <= MAX_HEALTH_SAMPLE_GAP_MS,
  );
  const previousRunnableJobs = new Map(
    canCarryRunnableObservation
      ? previousSnapshot!.jobs.filter((job) => job.queueState === "runnable").map((job) => [job.id, job])
      : [],
  );
  const jobsWithObservations = compactJobs.map((job) => {
    if (job.queueState !== "runnable" || !scan.complete) return job;
    const previous = previousRunnableJobs.get(job.id);
    const sameRunnableJob = previous
      && previous.runId === job.runId
      && previous.createdAt === job.createdAt
      && previous.status === job.status;
    const runnableObservedSince = sameRunnableJob
      ? previous.runnableObservedSince ?? previousSnapshot!.generatedAt
      : generatedAt;
    const idleCompatible = runnerInventoryComplete && hasCompatibleIdleRunner([...runnerMap.values()], job);
    const claimableObservedSince = idleCompatible
      ? sameRunnableJob && previous.claimableObservedSince
        ? previous.claimableObservedSince
        : generatedAt
      : undefined;
    return {
      ...job,
      runnableObservedSince,
      ...(claimableObservedSince ? { claimableObservedSince } : {}),
    };
  });
  const compact = {
    runners: [...runnerMap.values()].sort((left, right) => left.name.localeCompare(right.name)),
    jobs: jobsWithObservations,
    counts,
    runnableJobScan: scan,
    runnerInventoryComplete,
  };
  const stateVersion = createHash("sha256").update(JSON.stringify(compact)).digest("hex").slice(0, 24);
  return { availability: "live", ...compact, generatedAt, stateVersion };
};

export const createGiteaActivityRuntimeLoader = (
  env: AppEnv,
  dependencies: { client?: RuntimeClient; now?: () => Date } = {},
) => {
  const client = dependencies.client ?? (env.PROJECTBRAIN_GITEA_URL && env.PROJECTBRAIN_GITEA_TOKEN ? getGiteaClient(env) : undefined);
  const now = dependencies.now ?? (() => new Date());
  let cached: GiteaRuntimeSnapshot | undefined;
  let cachedAt = 0;
  let inFlight: Promise<GiteaRuntimeSnapshot> | undefined;

  return async (): Promise<GiteaRuntimeSnapshot> => {
    const checkedAt = now();
    const cacheLifetime = cached?.availability === "live" ? FRESH_CACHE_MS : ERROR_CACHE_MS;
    if (cached && checkedAt.getTime() - cachedAt < cacheLifetime) return cached;
    if (!client) {
      cached = {
        availability: "unavailable",
        runners: [],
        jobs: [],
        counts: { running: 0, runnable: 0, dependencyBlocked: 0 },
        runnableJobScan: { complete: false, observed: 0, total: null },
        runnerInventoryComplete: false,
        generatedAt: checkedAt.toISOString(),
        stateVersion: "gitea-runtime-unavailable",
        warning: "Gitea runtime monitoring is not configured.",
      };
      cachedAt = checkedAt.getTime();
      return cached;
    }
    if (inFlight) return inFlight;

    inFlight = Promise.allSettled([
      client.listUserActionRunners(),
      scanRunnableJobs(client),
      client.listUserActionJobs({ status: "pending", limit: 50 }),
      client.listUserActionJobs({ status: "in_progress", limit: 50 }),
      client.listUserActionJobs({ limit: 30 }),
    ])
      .then(([runnerResult, runnableResult, dependencyResult, runningResult, recentResult]) => {
        const jobResults = [runnableResult, dependencyResult, runningResult, recentResult];
        if (jobResults.every((result) => result.status === "rejected")) {
          const reason = jobResults.find((result) => result.status === "rejected")?.reason;
          throw reason instanceof Error ? reason : new Error("All Gitea job queries failed.");
        }
        const runners = runnerResult.status === "fulfilled" ? runnerResult.value.runners : [];
        const runnableResponse = runnableResult.status === "fulfilled" ? runnableResult.value : undefined;
        const dependencyResponse = dependencyResult.status === "fulfilled" ? dependencyResult.value : undefined;
        const runningResponse = runningResult.status === "fulfilled" ? runningResult.value : undefined;
        const recentResponse = recentResult.status === "fulfilled" ? recentResult.value : undefined;
        const jobs = [...new Map([
          ...(runningResponse?.jobs ?? []),
          ...(runnableResponse?.jobs ?? []),
          ...(dependencyResponse?.jobs ?? []),
          ...(recentResponse?.jobs ?? []),
        ].map((job) => [`${job.run_id}:${job.id}`, job])).values()];
        const derived = compactGiteaRuntime([], jobs, checkedAt.toISOString()).counts;
        const snapshot = compactGiteaRuntime(runners, jobs, checkedAt.toISOString(), {
          running: runningResponse?.total_count ?? derived.running,
          runnable: runnableResponse?.totalCount ?? derived.runnable,
          dependencyBlocked: dependencyResponse?.total_count ?? derived.dependencyBlocked,
        }, {
          complete: runnableResponse?.complete ?? false,
          observed: runnableResponse?.jobs.length ?? 0,
          total: runnableResponse?.totalCount ?? null,
        }, runnerResult.status === "fulfilled", cached);
        const warnings = [runnerResult, ...jobResults]
          .filter((result) => result.status === "rejected")
          .map((result) => result.status === "rejected"
            ? result.reason instanceof Error ? result.reason.message : String(result.reason)
            : "");
        if (runnableResponse?.warning) warnings.push(runnableResponse.warning);
        cached = warnings.length ? { ...snapshot, warning: `Partial Gitea monitoring failure: ${[...new Set(warnings)].join("; ")}` } : snapshot;
        cachedAt = checkedAt.getTime();
        return cached;
      })
      .catch((error: unknown) => {
        const warning = error instanceof Error ? error.message : "Gitea runtime monitoring failed.";
        cached = cached?.runners.length || cached?.jobs.length
          ? { ...cached, availability: "stale", warning }
          : {
            availability: "unavailable",
            runners: [],
            jobs: [],
            counts: { running: 0, runnable: 0, dependencyBlocked: 0 },
            runnableJobScan: { complete: false, observed: 0, total: null },
            runnerInventoryComplete: false,
            generatedAt: checkedAt.toISOString(),
            stateVersion: createHash("sha256").update(warning).digest("hex").slice(0, 24),
            warning,
          };
        cachedAt = checkedAt.getTime();
        return cached;
      })
      .finally(() => { inFlight = undefined; });
    return inFlight;
  };
};

export const isActiveRunnerJob = (status: string) => ACTIVE_JOB_STATUSES.has(status);
