import type { RunnerClaimDiagnosis, RuntimeJob, RuntimeQueueState, RuntimeRunner } from "@/shared/api/portfolioTypes";

export const runtimeQueueLabel: Record<RuntimeQueueState, string> = {
  running: "Bezig",
  runnable: "Wacht op runner",
  "dependency-blocked": "Wacht op eerdere job",
  completed: "Afgerond",
};

const conclusionLabel: Record<string, string> = {
  success: "Geslaagd",
  failure: "Mislukt",
  failed: "Mislukt",
  cancelled: "Geannuleerd",
  skipped: "Overgeslagen",
};

export const runtimeJobLabel = (job: RuntimeJob) => job.queueState === "completed"
  ? conclusionLabel[job.conclusion ?? job.status] ?? runtimeQueueLabel.completed
  : runtimeQueueLabel[job.queueState];

export const runtimeJobDetail = (job: RuntimeJob) => job.currentStep
  ?? (job.queueState === "dependency-blocked"
    ? "Start zodra de vereiste eerdere job is afgerond"
    : job.queueState === "runnable"
      ? "Staat in de wachtrij voor een geschikte vrije runner"
      : job.queueState === "running"
        ? "Wordt nu door een runner uitgevoerd"
        : "Uitvoering is afgerond");

export const runtimeJobGroups = <T extends RuntimeJob>(jobs: T[]) => ({
  running: jobs.filter((job) => job.queueState === "running"),
  runnable: jobs.filter((job) => job.queueState === "runnable"),
  dependencyBlocked: jobs.filter((job) => job.queueState === "dependency-blocked"),
  completed: jobs.filter((job) => job.queueState === "completed"),
});

const runtimeJobTimestamp = (job: RuntimeJob) => {
  const timestamp = Date.parse(job.completedAt ?? job.startedAt ?? job.createdAt);
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const latestCompletedRuntimeJobByRunner = <T extends RuntimeJob>(jobs: T[]) => jobs.reduce<Record<string, T>>((latest, job) => {
  if (job.queueState !== "completed" || !job.runnerName) return latest;
  const existing = latest[job.runnerName];
  if (!existing || runtimeJobTimestamp(job) > runtimeJobTimestamp(existing) || (runtimeJobTimestamp(job) === runtimeJobTimestamp(existing) && job.id > existing.id)) {
    latest[job.runnerName] = job;
  }
  return latest;
}, {});

export const getActivityOperationSections = <T extends RuntimeJob>(jobs: T[]) => {
  const groups = runtimeJobGroups(prioritizeRuntimeJobs(jobs));
  const failed = groups.completed.filter((job) => ["failed", "failure", "cancelled"].includes(job.conclusion ?? job.status));
  const completed = groups.completed.filter((job) => !failed.includes(job));
  return {
    active: groups.running,
    waitingForRunner: groups.runnable,
    waitingForDependency: groups.dependencyBlocked,
    recentCompleted: completed,
    recentFailed: failed,
  };
};

const activeRuntimeJobTimestamp = (job: RuntimeJob) => {
  const value = job.queueState === "running" ? job.startedAt ?? job.createdAt : job.createdAt;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Number.MAX_SAFE_INTEGER;
};

const runnableJobCreatedAtTimestamp = (job: RuntimeJob) => {
  const timestamp = Date.parse(job.createdAt);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Number.MAX_SAFE_INTEGER;
};

export const prioritizeRuntimeJobs = <T extends RuntimeJob>(jobs: T[]): T[] => {
  const rank = { running: 0, runnable: 1, "dependency-blocked": 2, completed: 3 };
  return [...jobs].sort((a, b) => {
    const rankDifference = rank[a.queueState] - rank[b.queueState];
    if (rankDifference) return rankDifference;
    if (a.queueState === "runnable") {
      return runnableJobCreatedAtTimestamp(a) - runnableJobCreatedAtTimestamp(b) || a.id - b.id;
    }
    const timeDifference = activeRuntimeJobTimestamp(a) - activeRuntimeJobTimestamp(b);
    return a.queueState === "completed"
      ? (timeDifference ? -timeDifference : b.id - a.id)
      : (timeDifference || b.id - a.id);
  });
};

export const oldestRunnableRuntimeJob = <T extends RuntimeJob>(jobs: T[]): T | undefined =>
  prioritizeRuntimeJobs(jobs.filter((job) => job.queueState === "runnable"))[0];

const normalizedRunnerLabel = (label: string) => label.trim().toLowerCase();

export const runtimeCompatibleIdleRunnerCount = (job: RuntimeJob, runners: RuntimeRunner[]) => {
  const required = (job.labels ?? []).map(normalizedRunnerLabel).filter(Boolean);
  return runners.filter((runner) => {
    if (runner.disabled || runner.busy || (runner.status !== "online" && runner.status !== "observed")) return false;
    if (!required.length) return true;
    const available = new Set(runner.labels.map(normalizedRunnerLabel).filter(Boolean));
    return required.every((label) => available.has(label));
  }).length;
};

export const runtimeJobAgeMinutes = (job: RuntimeJob, now = Date.now()) => {
  const timestamp = activeRuntimeJobTimestamp(job);
  if (!Number.isFinite(timestamp) || timestamp === Number.MAX_SAFE_INTEGER || timestamp > now) return undefined;
  return Math.max(0, Math.floor((now - timestamp) / 60_000));
};

const durationLabel = (minutes: number) => {
  if (minutes < 1) return "< 1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}u ${remainder}m` : `${hours}u`;
};

export const runtimeJobTimingLabel = (job: RuntimeJob, now = Date.now()) => {
  const minutes = runtimeJobAgeMinutes(job, now);
  if (minutes === undefined) return undefined;
  if (job.queueState === "runnable" || job.queueState === "dependency-blocked") {
    const age = minutes < 1 ? "minder dan 1 min" : durationLabel(minutes);
    return `Aangemaakt ${age} geleden`;
  }
  if (job.queueState === "running") return `Bezig ${durationLabel(minutes)}`;
  return undefined;
};

export type RuntimeJobClaimPresentation = { label: string; detail: string; state: RunnerClaimDiagnosis["state"] };

export const runtimeWaitLabel = (seconds: number) => seconds < 60 ? `${seconds} sec` : seconds < 3_600 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 3_600)}u ${Math.floor(seconds % 3_600 / 60)}m`;

export const runtimeJobClaimPresentation = (diagnosis?: RunnerClaimDiagnosis): RuntimeJobClaimPresentation => {
  if (!diagnosis) return { state: "unknown", label: "Oorzaak onbekend", detail: "Voor deze job is geen claimdiagnose beschikbaar. De ontbrekende diagnose bewijst geen runner- of labelblokkade." };
  const wait = diagnosis.waitSeconds > 0 ? `Job wacht ${runtimeWaitLabel(diagnosis.waitSeconds)} sinds uitvoerbaar waargenomen` : "Waarnemingsduur nog onbekend.";
  const claimableWait = diagnosis.claimableWaitSeconds > 0 ? `Geschikt en vrij ${runtimeWaitLabel(diagnosis.claimableWaitSeconds)}` : undefined;
  switch (diagnosis.state) {
    case "claimable": return { state: diagnosis.state, label: "Claimbaar", detail: ["Een compatibele vrije runner is beschikbaar.", wait, claimableWait].filter(Boolean).join(" ") };
    case "capacity-wait": return { state: diagnosis.state, label: "Capaciteit bezet", detail: [diagnosis.compatibleRunnerNames.length ? `Compatibele runner(s): ${diagnosis.compatibleRunnerNames.join(", ")}; momenteel bezet.` : "Compatibele runners zijn momenteel bezet.", wait].join(" ") };
    case "label-blocked": return { state: diagnosis.state, label: "Geen labelmatch", detail: [`Geen online runner past bij labels: ${diagnosis.requiredLabels.join(", ") || "geen labels gerapporteerd"}.`, wait].join(" ") };
    case "polling-stalled": return { state: diagnosis.state, label: "Claim blijft uit", detail: ["Een compatibele vrije runner is beschikbaar, maar de job is nog niet geclaimd.", wait, claimableWait].filter(Boolean).join(" ") };
    case "unknown": return { state: diagnosis.state, label: "Oorzaak onbekend", detail: `De runnerinventaris of queued-jobscan is onvolledig; er is geen betrouwbare oorzaak vastgesteld. ${wait}` };
  }
};

export const runtimeRunnerCapacity = (runners: RuntimeRunner[]) => {
  const enabled = runners.filter((runner) => !runner.disabled);
  const online = enabled.filter((runner) => runner.status === "online" || runner.status === "observed");
  const busy = online.filter((runner) => runner.busy);
  return {
    total: runners.length,
    enabled: enabled.length,
    online: online.length,
    busy: busy.length,
    idle: online.filter((runner) => !runner.busy).length,
    disabled: runners.length - enabled.length,
  };
};

export const runtimeRunnerCapacityPresentation = (
  capacity: ReturnType<typeof runtimeRunnerCapacity>,
  inventoryComplete: boolean,
) => inventoryComplete
  ? { value: `${capacity.idle}/${capacity.online}`, label: "online runners vrij" }
  : { value: "?", label: "runnercapaciteit onbekend" };

export const runtimeQueueExplanation = (
  queued: number,
  dependencyBlocked: number,
  idleRunners: number,
  runnerInventoryComplete = true,
  onlineRunners?: number,
) => {
  if (queued > 0 && !runnerInventoryComplete) {
    return `${queued} ${queued === 1 ? "job wacht" : "jobs wachten"} op een runner; de runnerinventaris is niet beschikbaar, dus vrije capaciteit is onbekend.`;
  }
  if (queued > 0 && onlineRunners === 0) {
    return `${queued} ${queued === 1 ? "job wacht" : "jobs wachten"} op een runner; er zijn momenteel geen online runners beschikbaar. Dit zijn nog geen afgeronde jobs.`;
  }
  if (queued > 0 && idleRunners === 0) {
    return `${queued} ${queued === 1 ? "job wacht" : "jobs wachten"} op een runner; alle online runners zijn momenteel bezig. Dit zijn nog geen afgeronde jobs.`;
  }
  if (queued > 0) {
    return `${queued} ${queued === 1 ? "job staat" : "jobs staan"} klaar om door een geschikte runner opgepakt te worden. Er ${idleRunners === 1 ? "is" : "zijn"} ${idleRunners} vrije ${idleRunners === 1 ? "runner" : "runners"}; als dit blijft staan, controleer of de vereiste joblabels aansluiten op de runnerlabels.`;
  }
  if (dependencyBlocked > 0) {
    return `${dependencyBlocked} ${dependencyBlocked === 1 ? "job wacht" : "jobs wachten"} uitsluitend op een eerdere job in dezelfde workflow.`;
  }
  return "Er staat geen uitvoeringswerk in de wachtrij.";
};
