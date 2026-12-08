import type { CompactRunner, CompactRunnerJob, GiteaRuntimeSnapshot } from "./activityRuntime.js";
import { isOnlineRunner, runnerMatchesJob } from "./runnerCompatibility.js";

export type RunnerClaimState = "claimable" | "capacity-wait" | "label-blocked" | "polling-stalled" | "unknown";

export type RunnerClaimDiagnosis = {
  jobId: number;
  jobName: string;
  repository?: string;
  waitSeconds: number;
  claimableWaitSeconds: number;
  state: RunnerClaimState;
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

const waitSecondsFor = (job: CompactRunnerJob, now: number) => {
  const observedSince = Date.parse(job.runnableObservedSince ?? "");
  if (!Number.isFinite(observedSince) || observedSince <= 0 || observedSince > now) return 0;
  return Math.max(0, Math.floor((now - observedSince) / 1_000));
};

const claimableWaitSecondsFor = (job: CompactRunnerJob, now: number) => {
  const observedSince = Date.parse(job.claimableObservedSince ?? "");
  if (!Number.isFinite(observedSince) || observedSince <= 0 || observedSince > now) return 0;
  return Math.max(0, Math.floor((now - observedSince) / 1_000));
};

export const evaluateRunnerClaimHealth = (
  runtime: Pick<GiteaRuntimeSnapshot, "runners" | "jobs" | "generatedAt"> & Partial<Pick<GiteaRuntimeSnapshot, "availability" | "runnableJobScan" | "runnerInventoryComplete">>,
  options: { stallSeconds?: number; now?: number } = {},
): RunnerClaimHealth => {
  const requestedNow = options.now ?? Date.now();
  const sampleTime = Date.parse(runtime.generatedAt);
  const now = Number.isFinite(sampleTime) && sampleTime > 0 ? Math.min(requestedNow, sampleTime) : 0;
  const thresholdSeconds = Math.max(30, Math.min(3_600, Math.trunc(options.stallSeconds ?? 120)));
  const runners = runtime.runners.filter(isOnlineRunner);
  const queued = runtime.jobs.filter((job) => job.queueState === "runnable");
  const runnerInventoryComplete = runtime.runnerInventoryComplete !== false
    && runtime.availability !== "stale"
    && runtime.availability !== "unavailable";
  const coverage = runtime.runnableJobScan
    ? {
      complete: runtime.availability !== "stale" && runtime.availability !== "unavailable" && runtime.runnableJobScan.complete,
      observed: runtime.runnableJobScan.observed,
      total: runtime.runnableJobScan.total,
    }
    : { complete: true, observed: queued.length, total: queued.length };

  const diagnoses = queued.map((job): RunnerClaimDiagnosis => {
    if (!runnerInventoryComplete) {
      return {
        jobId: job.id,
        jobName: job.name,
        ...(job.repository ? { repository: job.repository } : {}),
        waitSeconds: waitSecondsFor(job, now),
        claimableWaitSeconds: 0,
        state: "unknown",
        requiredLabels: [...job.labels],
        compatibleRunnerNames: [],
        compatibleIdleRunnerNames: [],
      };
    }
    const compatible = runners.filter((runner) => runnerMatchesJob(runner, job));
    const idleCompatible = compatible.filter((runner) => !runner.busy);
    const waitSeconds = waitSecondsFor(job, now);
    const claimableWaitSeconds = idleCompatible.length ? claimableWaitSecondsFor(job, now) : 0;
    const state: RunnerClaimState = !compatible.length
      ? "label-blocked"
      : !idleCompatible.length
        ? "capacity-wait"
        : coverage.complete && claimableWaitSeconds >= thresholdSeconds
          ? "polling-stalled"
          : "claimable";
    return {
      jobId: job.id,
      jobName: job.name,
      ...(job.repository ? { repository: job.repository } : {}),
      waitSeconds,
      claimableWaitSeconds,
      state,
      requiredLabels: [...job.labels],
      compatibleRunnerNames: compatible.map((runner) => runner.name),
      compatibleIdleRunnerNames: idleCompatible.map((runner) => runner.name),
    };
  }).sort((left, right) => right.waitSeconds - left.waitSeconds || left.jobId - right.jobId);

  const counts = {
    queued: diagnoses.length,
    claimable: diagnoses.filter((entry) => entry.state === "claimable").length,
    capacityWait: diagnoses.filter((entry) => entry.state === "capacity-wait").length,
    labelBlocked: diagnoses.filter((entry) => entry.state === "label-blocked").length,
    pollingStalled: diagnoses.filter((entry) => entry.state === "polling-stalled").length,
    unknown: diagnoses.filter((entry) => entry.state === "unknown").length,
  };
  return {
    status: !coverage.complete || !runnerInventoryComplete
      ? "incomplete"
      : counts.pollingStalled ? "stalled" : counts.labelBlocked ? "degraded" : "healthy",
    thresholdSeconds,
    generatedAt: runtime.generatedAt,
    oldestWaitSeconds: diagnoses.reduce((oldest, entry) => Math.max(oldest, entry.waitSeconds), 0),
    oldestClaimableWaitSeconds: diagnoses.reduce((oldest, entry) => Math.max(oldest, entry.claimableWaitSeconds), 0),
    coverage,
    runnerInventoryComplete,
    recoveryOwner: "appops-runner-fleet",
    recoveryPolicy: "controller-owned",
    counts,
    jobs: diagnoses.slice(0, 50),
  };
};
