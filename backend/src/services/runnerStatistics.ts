import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import type { CompactRunnerJob, GiteaRuntimeSnapshot } from "./activityRuntime.js";

const runnerProfileIdSchema = z.enum(["checks", "backend", "frontend", "security", "browser", "build"]);
export type RunnerProfileId = z.infer<typeof runnerProfileIdSchema>;
const nullableCount = z.number().int().finite().min(0).max(1_000_000).nullable();
const nullableSeconds = z.number().finite().min(0).max(31_536_000).nullable();
const nullableCpu = z.number().finite().min(0).max(1_024).nullable();
const nullableBytes = z.number().int().finite().min(0).max(1_125_899_906_842_624).nullable();
const nullableTimestamp = z.string().datetime({ offset: true }).nullable();

export const runnerStatisticsProfileSchema = z.object({
  id: runnerProfileIdSchema,
  displayName: z.string().min(1).max(80),
  labels: z.array(z.string().min(1).max(120)).max(32),
  runnerName: z.string().min(1).max(120).nullable(),
  status: z.string().min(1).max(40),
  queueDepth: nullableCount,
  activeJobs: nullableCount,
  oldestQueuedSeconds: nullableSeconds,
  reason: z.string().max(240).nullable(),
  cpuLimit: nullableCpu,
  memoryLimitBytes: nullableBytes,
  cpuUsed: nullableCpu,
  memoryUsedBytes: nullableBytes,
  completedJobs: z.number().int().finite().min(0).max(1_000_000),
  p50WaitSeconds: nullableSeconds,
  p95WaitSeconds: nullableSeconds,
  p50DurationSeconds: nullableSeconds,
  p95DurationSeconds: nullableSeconds,
  lastDurationSeconds: nullableSeconds.optional(),
}).superRefine((profile, context) => {
  if (profile.p50WaitSeconds !== null && profile.p95WaitSeconds !== null && profile.p95WaitSeconds < profile.p50WaitSeconds) {
    context.addIssue({ code: "custom", path: ["p95WaitSeconds"], message: "p95 wait must be at least p50 wait" });
  }
  if (profile.p50DurationSeconds !== null && profile.p95DurationSeconds !== null && profile.p95DurationSeconds < profile.p50DurationSeconds) {
    context.addIssue({ code: "custom", path: ["p95DurationSeconds"], message: "p95 duration must be at least p50 duration" });
  }
  if (profile.completedJobs === 0 && [profile.p50WaitSeconds, profile.p95WaitSeconds, profile.p50DurationSeconds, profile.p95DurationSeconds, profile.lastDurationSeconds].some((value) => value !== null && value !== undefined)) {
    context.addIssue({ code: "custom", message: "job percentiles and last duration require at least one completed job" });
  }
});
export type RunnerStatisticsProfile = z.infer<typeof runnerStatisticsProfileSchema>;

export const runnerStatisticsSchema = z.object({
  schemaVersion: z.literal(1),
  status: z.enum(["healthy", "degraded", "unavailable", "not_configured"]),
  generatedAt: z.string().datetime({ offset: true }),
  scope: z.literal("ci-fleet"),
  budget: z.object({
    cpuLimit: z.union([z.literal(8), z.null()]),
    memoryLimitBytes: z.union([z.literal(17_179_869_184), z.null()]),
    activeJobLimit: z.union([z.literal(2), z.null()]),
    heavyJobLimit: z.union([z.literal(1), z.null()]),
    reservedCpu: nullableCpu,
    reservedMemoryBytes: nullableBytes,
    activeJobs: nullableCount,
    heavyJobs: nullableCount,
  }),
  host: z.object({
    cpuBusyPercent: z.number().finite().min(0).max(100).nullable(),
    loadRatio: z.number().finite().min(0).max(1_000).nullable(),
    availableMemoryBytes: nullableBytes,
    cacheFreeBytes: nullableBytes,
  }),
  profiles: z.array(runnerStatisticsProfileSchema).max(6).superRefine((profiles, context) => {
    const ids = profiles.map((profile) => profile.id);
    if (new Set(ids).size !== ids.length) context.addIssue({ code: "custom", message: "profile ids must be unique" });
  }),
  window: z.object({
    startAt: nullableTimestamp,
    endAt: nullableTimestamp,
    completedJobs: z.number().int().finite().min(0).max(1_000_000),
    samples: z.number().int().finite().min(0).max(1_000_000),
    coverage: z.enum(["bounded", "complete", "unavailable"]),
  }).superRefine((window, context) => {
    if (window.startAt && window.endAt && Date.parse(window.startAt) > Date.parse(window.endAt)) {
      context.addIssue({ code: "custom", path: ["endAt"], message: "window end must not precede its start" });
    }
  }),
  history: z.array(z.object({
    at: z.string().datetime({ offset: true }),
    activeJobs: nullableCount,
    queuedJobs: nullableCount,
    cpuUsed: nullableCpu,
    memoryUsedBytes: nullableBytes,
  })).max(288).superRefine((history, context) => {
    for (let index = 1; index < history.length; index += 1) {
      if (Date.parse(history[index]!.at) <= Date.parse(history[index - 1]!.at)) {
        context.addIssue({ code: "custom", path: [index, "at"], message: "history timestamps must increase" });
        break;
      }
    }
  }),
});
export type RunnerStatisticsSnapshot = z.infer<typeof runnerStatisticsSchema>;


export const APPOPS_RUNNER_STATISTICS_TOOL = "gitea.actions.runners.statistics";
const REFRESH_INTERVAL_MS = 30_000;
const MAX_RESPONSE_AGE_MS = 120_000;
const MAX_FUTURE_SKEW_MS = 30_000;
const MAX_HISTORY_AGE_MS = 24 * 60 * 60 * 1_000;
const MCP_TIMEOUT_MS = 5_000;
const MAX_MCP_RESPONSE_BYTES = 1_048_576;
const DEFAULT_PROFILES: ReadonlyArray<{ id: RunnerProfileId; displayName: string; labels: string[] }> = [
  { id: "checks", displayName: "ITWorx CI · Checks", labels: ["itworx-ci-checks"] },
  { id: "backend", displayName: "ITWorx CI · Backend", labels: ["itworx-ci-backend"] },
  { id: "frontend", displayName: "ITWorx CI · Frontend", labels: ["itworx-ci-frontend"] },
  { id: "security", displayName: "ITWorx CI · Security", labels: ["itworx-ci-security"] },
  { id: "browser", displayName: "ITWorx CI · Browser", labels: ["itworx-ci-browser"] },
  { id: "build", displayName: "ITWorx CI · Build", labels: ["itworx-ci-build"] },
];

export type AppOpsRunnerStatisticsResult = {
  snapshot: RunnerStatisticsSnapshot;
  source: "appops" | "not_configured";
  warning?: string;
};

export type GiteaRunnerStatisticsProfile = {
  id: RunnerProfileId;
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
  availability: GiteaRuntimeSnapshot["availability"];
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

const emptySnapshot = (status: "unavailable" | "not_configured", now: Date): RunnerStatisticsSnapshot => ({
  schemaVersion: 1,
  status,
  generatedAt: now.toISOString(),
  scope: "ci-fleet",
  budget: { cpuLimit: null, memoryLimitBytes: null, activeJobLimit: null, heavyJobLimit: null, reservedCpu: null, reservedMemoryBytes: null, activeJobs: null, heavyJobs: null },
  host: { cpuBusyPercent: null, loadRatio: null, availableMemoryBytes: null, cacheFreeBytes: null },
  profiles: [],
  window: { startAt: null, endAt: null, completedJobs: 0, samples: 0, coverage: "unavailable" },
  history: [],
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const sanitizeReason = (value: string, token?: string): string => {
  let reason = value
    .replace(/(bearer\s+)[^\s,;]+/gi, "$1[redacted]")
    .replace(/\b(token|secret|password|authorization|api[_-]?key)\b(\s*[:=]\s*)[^\s,;]+/gi, "$1$2[redacted]");
  if (token) reason = reason.split(token).join("[redacted]");
  return reason;
};

const valueFromToolResult = (result: unknown): unknown => {
  if (!isRecord(result) || result.isError === true) throw new Error("AppOps statistics tool failed.");
  if (isRecord(result.structuredContent)) return result.structuredContent;
  if (Array.isArray(result.content)) {
    const textItems = result.content.filter((item) => isRecord(item) && item.type === "text" && typeof item.text === "string");
    if (textItems.length === 1) {
      try { return JSON.parse(textItems[0]!.text as string) as unknown; }
      catch { throw new Error("AppOps statistics tool returned invalid data."); }
    }
  }
  throw new Error("AppOps statistics tool returned no structured data.");
};

const safeEndpoint = (value: string): URL => {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("AppOps MCP endpoint must use HTTPS.");
  if (url.username || url.password || url.search || url.hash) throw new Error("AppOps MCP endpoint configuration is invalid.");
  return url;
};

const abortError = (): Error => new Error("AppOps statistics request was interrupted.");

const raceWithSignal = <T>(operation: Promise<T>, signal: AbortSignal): Promise<T> => {
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    operation.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      },
    );
  });
};

export const createOriginBoundFetch = (
  endpoint: string,
  fetchImpl: FetchLike = globalThis.fetch,
  deadlineSignal?: AbortSignal,
): FetchLike => {
  const target = safeEndpoint(endpoint);
  return async (input, init) => {
    let requestUrl: URL;
    try {
      requestUrl = new URL(input instanceof Request ? input.url : input.toString());
    } catch {
      throw new Error("AppOps MCP request target is invalid.");
    }
    if (requestUrl.origin !== target.origin || requestUrl.pathname !== target.pathname) {
      throw new Error("AppOps MCP request target was outside the configured endpoint.");
    }
    const signals = [init?.signal, deadlineSignal].filter((signal): signal is AbortSignal => signal !== undefined);
    const signal = signals.length > 1 ? AbortSignal.any(signals) : signals[0];
    const request = Promise.resolve(fetchImpl(input, {
      ...init,
      ...(signal ? { signal } : {}),
      credentials: "omit",
      redirect: "error",
    }));
    let response: Response;
    try {
      response = signal ? await raceWithSignal(request, signal) : await request;
    } catch (error) {
      // A custom fetch may ignore AbortSignal and resolve after the caller has
      // left. Release any response it eventually creates without waiting for it.
      void request.then((lateResponse) => lateResponse.body?.cancel()).catch(() => undefined);
      throw error;
    }
    if (!response.body) return response;
    const reader = response.body.getReader();
    let receivedBytes = 0;
    const cancelReader = () => { void reader.cancel().catch(() => undefined); };
    if (signal?.aborted) cancelReader();
    else signal?.addEventListener("abort", cancelReader, { once: true });
    const removeAbortListener = () => signal?.removeEventListener("abort", cancelReader);
    const boundedBody = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const next = await reader.read();
          if (next.done) {
            removeAbortListener();
            controller.close();
            return;
          }
          receivedBytes += next.value.byteLength;
          if (receivedBytes > MAX_MCP_RESPONSE_BYTES) {
            await reader.cancel();
            removeAbortListener();
            controller.error(new Error("AppOps statistics response exceeded the size limit."));
            return;
          }
          controller.enqueue(next.value);
        } catch {
          removeAbortListener();
          controller.error(new Error("AppOps statistics response could not be read."));
        }
      },
      async cancel(reason) {
        removeAbortListener();
        await reader.cancel(reason);
      },
    });
    return new Response(boundedBody, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
};

export const readAppOpsTool = async (
  endpoint: string,
  token: string,
  options: { timeoutMs?: number; fetch?: FetchLike } = {},
): Promise<unknown> => {
  const url = safeEndpoint(endpoint);
  const requestedTimeout = options.timeoutMs ?? MCP_TIMEOUT_MS;
  const timeoutMs = Number.isFinite(requestedTimeout)
    ? Math.min(MCP_TIMEOUT_MS, Math.max(1, requestedTimeout))
    : MCP_TIMEOUT_MS;
  const deadline = new AbortController();
  let rejectDeadline: (reason: Error) => void = () => undefined;
  const deadlineReached = new Promise<never>((_resolve, reject) => { rejectDeadline = reject; });
  const onDeadline = () => rejectDeadline(new Error("AppOps statistics request timed out."));
  deadline.signal.addEventListener("abort", onDeadline, { once: true });
  const timeoutHandle = setTimeout(() => deadline.abort(), timeoutMs);
  let client: Client | undefined;
  try {
    const transport = new StreamableHTTPClientTransport(url, {
      requestInit: {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "omit",
        redirect: "error",
      },
      fetch: createOriginBoundFetch(endpoint, options.fetch ?? globalThis.fetch, deadline.signal),
      reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 100, reconnectionDelayGrowFactor: 1, maxReconnectionDelay: 100 },
    });
    client = new Client({ name: "projectbrain-runner-statistics", version: "1.0.0" });
    const operation = (async () => {
      await client!.connect(transport);
      return valueFromToolResult(await client!.callTool({ name: APPOPS_RUNNER_STATISTICS_TOOL }));
    })();
    try {
      return await Promise.race([operation, deadlineReached]);
    } catch (error) {
      if (deadline.signal.aborted) throw new Error("AppOps statistics request timed out.", { cause: error });
      throw error;
    }
  } finally {
    clearTimeout(timeoutHandle);
    deadline.signal.removeEventListener("abort", onDeadline);
    try { await client?.close(); } catch { /* closing the read-only session has no bearing on the snapshot */ }
  }
};

const validateSnapshot = (value: unknown, now: Date, token?: string): { snapshot: RunnerStatisticsSnapshot; warning?: string } => {
  const parsed = runnerStatisticsSchema.safeParse(value);
  if (!parsed.success) return { snapshot: emptySnapshot("unavailable", now), warning: "AppOps runner statistics returned an invalid snapshot." };
  const snapshot = parsed.data;
  const generatedAt = Date.parse(snapshot.generatedAt);
  const age = now.getTime() - generatedAt;
  if (!Number.isFinite(age) || age < -MAX_FUTURE_SKEW_MS || age > MAX_RESPONSE_AGE_MS) {
    return { snapshot: emptySnapshot("unavailable", now), warning: "AppOps runner statistics are outside the accepted freshness window." };
  }
  if ((snapshot.window.startAt && Date.parse(snapshot.window.startAt) > generatedAt)
    || (snapshot.window.endAt && Date.parse(snapshot.window.endAt) > generatedAt)) {
    return { snapshot: emptySnapshot("unavailable", now), warning: "AppOps runner statistics contain a future window timestamp." };
  }
  if (snapshot.history.some((sample) => Date.parse(sample.at) > generatedAt)) {
    return { snapshot: emptySnapshot("unavailable", now), warning: "AppOps runner statistics contain a future history timestamp." };
  }
  const cutoff = generatedAt - MAX_HISTORY_AGE_MS;
  const history = snapshot.history.filter((sample) => Date.parse(sample.at) >= cutoff);
  const expectedIds = new Set(DEFAULT_PROFILES.map((profile) => profile.id));
  const observedIds = new Set(snapshot.profiles.map((profile) => profile.id));
  const missingProfiles = [...expectedIds].some((id) => !observedIds.has(id));
  const partialCoverage = snapshot.window.coverage === "unavailable";
  const missingBudget = [snapshot.budget.cpuLimit, snapshot.budget.memoryLimitBytes, snapshot.budget.activeJobLimit, snapshot.budget.heavyJobLimit].some((value) => value === null);
  const degraded = history.length !== snapshot.history.length || missingProfiles || partialCoverage || missingBudget;
  const sanitizedProfiles = snapshot.profiles.map((profile) => ({
    ...profile,
    displayName: sanitizeReason(profile.displayName, token),
    labels: profile.labels.map((label) => sanitizeReason(label, token)),
    runnerName: profile.runnerName === null ? null : sanitizeReason(profile.runnerName, token),
    status: sanitizeReason(profile.status, token),
    reason: profile.reason === null ? null : sanitizeReason(profile.reason, token),
  }));
  return {
    snapshot: {
      ...snapshot,
      status: snapshot.status === "healthy" && degraded ? "degraded" : snapshot.status,
      profiles: sanitizedProfiles,
      history,
    },
    ...(degraded ? { warning: "AppOps runner statistics have bounded, stale, or partial sample coverage." } : {}),
  };
};

export const createAppOpsRunnerStatisticsLoader = (
  env: Pick<AppEnv, "PROJECTBRAIN_APPOPS_MCP_URL" | "PROJECTBRAIN_APPOPS_MCP_TOKEN">,
  dependencies: { now?: () => Date; read?: () => Promise<unknown> } = {},
) => {
  const now = dependencies.now ?? (() => new Date());
  const read = dependencies.read ?? (() => {
    if (!env.PROJECTBRAIN_APPOPS_MCP_URL || !env.PROJECTBRAIN_APPOPS_MCP_TOKEN) throw new Error("AppOps MCP is not configured.");
    return readAppOpsTool(env.PROJECTBRAIN_APPOPS_MCP_URL, env.PROJECTBRAIN_APPOPS_MCP_TOKEN);
  });
  let cachedAt = 0;
  let cached: AppOpsRunnerStatisticsResult | undefined;
  let inFlight: Promise<AppOpsRunnerStatisticsResult> | undefined;

  return async (): Promise<AppOpsRunnerStatisticsResult> => {
    const checkedAt = now();
    if (!env.PROJECTBRAIN_APPOPS_MCP_URL || !env.PROJECTBRAIN_APPOPS_MCP_TOKEN) {
      const completelyAbsent = !env.PROJECTBRAIN_APPOPS_MCP_URL && !env.PROJECTBRAIN_APPOPS_MCP_TOKEN;
      if (completelyAbsent && (!cached || cached.source !== "not_configured")) {
        cached = { snapshot: emptySnapshot("not_configured", checkedAt), source: "not_configured", warning: "AppOps runner statistics are not configured." };
      }
      if (completelyAbsent) return structuredClone(cached!);
      return { snapshot: emptySnapshot("unavailable", checkedAt), source: "appops", warning: "AppOps runner statistics are only partially configured." };
    }
    const age = checkedAt.getTime() - cachedAt;
    if (cached && age >= 0 && age < REFRESH_INTERVAL_MS) return structuredClone(cached);
    if (inFlight) return inFlight.then((value) => structuredClone(value));

    inFlight = read()
      .then((value) => {
        const payload = isRecord(value) && "schemaVersion" in value ? value : valueFromToolResult(value);
        const validated = validateSnapshot(payload, checkedAt, env.PROJECTBRAIN_APPOPS_MCP_TOKEN);
        cached = { snapshot: validated.snapshot, source: "appops", ...(validated.warning ? { warning: validated.warning } : {}) };
        return cached;
      })
      .catch(() => {
        cached = { snapshot: emptySnapshot("unavailable", checkedAt), source: "appops", warning: "AppOps runner statistics could not be loaded." };
        return cached;
      })
      .finally(() => { cachedAt = checkedAt.getTime(); inFlight = undefined; });
    return inFlight.then((value) => structuredClone(value));
  };
};

const percentile = (values: number[], p: number): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? null;
};

const parseSampleTime = (value: string | undefined, nowMs: number): number | null => {
  if (!value || value.startsWith("1970-01-01")) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= nowMs + MAX_FUTURE_SKEW_MS ? parsed : null;
};

const deduplicateAttempts = (jobs: CompactRunnerJob[]): CompactRunnerJob[] => {
  const attempts = new Map<string, CompactRunnerJob>();
  for (const job of jobs) {
    const key = `${job.runId}:${job.id}`;
    const previous = attempts.get(key);
    if (!previous || job.runAttempt > previous.runAttempt || (job.runAttempt === previous.runAttempt && Boolean(job.completedAt) && !previous.completedAt)) attempts.set(key, job);
  }
  return [...attempts.values()];
};

const profileForJob = (job: CompactRunnerJob, profiles: RunnerStatisticsProfile[]): RunnerProfileId[] => {
  const labels = job.labels.map((label) => label.toLowerCase());
  const profileLabels = labels.filter((label) => label.startsWith("itworx-ci-"));
  if (profileLabels.length > 0) {
    if (profileLabels.length !== 1) return [];
    const explicit = DEFAULT_PROFILES.find((profile) => profile.labels.includes(profileLabels[0]!));
    return explicit ? [explicit.id] : [];
  }
  if ((job.queueState !== "running" && job.queueState !== "completed") || !job.runnerName) return [];
  const fixedRunnerProfiles = DEFAULT_PROFILES.filter((definition) => profiles.some((profile) => profile.id === definition.id && profile.runnerName === job.runnerName));
  return fixedRunnerProfiles.length === 1 ? [fixedRunnerProfiles[0]!.id] : [];
};

const safeCompletedSample = (job: CompactRunnerJob, nowMs: number) => {
  if (job.queueState !== "completed") return undefined;
  const created = parseSampleTime(job.createdAt, nowMs);
  const started = parseSampleTime(job.startedAt, nowMs);
  const completed = parseSampleTime(job.completedAt, nowMs);
  if (created === null || started === null || completed === null || started < created || completed < started) return undefined;
  return { created, started, completed, wait: (started - created) / 1_000, duration: (completed - started) / 1_000 };
};

export const createGiteaRunnerStatisticsFallback = (
  runtime: GiteaRuntimeSnapshot,
  options: { now?: () => Date; authoritativeProfiles?: RunnerStatisticsProfile[] } = {},
): GiteaRunnerStatisticsFallback => {
  const nowMs = (options.now ?? (() => new Date()))().getTime();
  const snapshotTime = Date.parse(runtime.generatedAt);
  const observedAtMs = Number.isFinite(snapshotTime) && snapshotTime > 0 && snapshotTime <= nowMs + MAX_FUTURE_SKEW_MS ? snapshotTime : nowMs;
  const jobs = deduplicateAttempts(runtime.jobs);
  const mappedProfile = new Map(jobs.map((job) => [job, profileForJob(job, options.authoritativeProfiles ?? [])]));
  const hasUnattributedRunnableJob = jobs.some((job) => job.queueState === "runnable" && (mappedProfile.get(job)?.length ?? 0) === 0);
  const profiles = DEFAULT_PROFILES.map((definition): GiteaRunnerStatisticsProfile => {
    const matchedJobs = jobs.filter((job) => mappedProfile.get(job)?.includes(definition.id));
    const queued = matchedJobs.filter((job) => job.queueState === "runnable");
    const running = matchedJobs.filter((job) => job.queueState === "running");
    const queueAges = queued.flatMap((job) => {
      const created = parseSampleTime(job.createdAt, observedAtMs);
      return created === null ? [] : [Math.max(0, (observedAtMs - created) / 1_000)];
    });
    const completed = matchedJobs.flatMap((job) => {
      const sample = safeCompletedSample(job, observedAtMs);
      return sample ? [{ job, ...sample }] : [];
    });
    const latest = [...completed].sort((left, right) => right.completed - left.completed)[0];
    const completeQueueScan = runtime.availability === "live" && runtime.runnableJobScan.complete;
    return {
      ...definition,
      queueDepth: completeQueueScan && !hasUnattributedRunnableJob ? queued.length : null,
      queueObserved: queued.length,
      activeJobsObserved: running.length,
      oldestQueuedSeconds: queueAges.length ? Math.max(...queueAges) : null,
      completedJobs: completed.length,
      samples: completed.length,
      p50WaitSeconds: percentile(completed.map((sample) => sample.wait), 0.5),
      p95WaitSeconds: percentile(completed.map((sample) => sample.wait), 0.95),
      p50DurationSeconds: percentile(completed.map((sample) => sample.duration), 0.5),
      p95DurationSeconds: percentile(completed.map((sample) => sample.duration), 0.95),
      lastDurationSeconds: latest?.duration ?? null,
      window: {
        startAt: completed.length ? new Date(Math.min(...completed.map((sample) => sample.created))).toISOString() : null,
        endAt: latest ? new Date(latest.completed).toISOString() : null,
        coverage: runtime.availability === "unavailable" ? "unavailable" : "bounded",
      },
    };
  });
  const observed = jobs.filter((job) => job.queueState !== "completed");
  const unattributed = jobs.filter((job) => (mappedProfile.get(job)?.length ?? 0) === 0);
  const queuedTotal = runtime.runnableJobScan.total;
  return {
    source: "gitea",
    availability: runtime.availability,
    generatedAt: runtime.generatedAt,
    runners: {
      observed: runtime.runners.length,
      busyObserved: runtime.runners.filter((runner) => runner.busy).length,
      disabledObserved: runtime.runners.filter((runner) => runner.disabled).length,
      inventoryComplete: runtime.runnerInventoryComplete,
    },
    jobs: {
      runningObserved: observed.filter((job) => job.queueState === "running").length,
      queuedObserved: observed.filter((job) => job.queueState === "runnable").length,
      dependencyBlockedObserved: observed.filter((job) => job.queueState === "dependency-blocked").length,
      queuedTotal,
      queuedCoverage: runtime.availability === "unavailable" ? "unavailable" : runtime.runnableJobScan.complete ? "complete" : "bounded",
      unattributedObserved: {
        running: unattributed.filter((job) => job.queueState === "running").length,
        queued: unattributed.filter((job) => job.queueState === "runnable").length,
        dependencyBlocked: unattributed.filter((job) => job.queueState === "dependency-blocked").length,
        completed: unattributed.filter((job) => job.queueState === "completed").length,
        total: unattributed.length,
      },
      unattributedCoverage: runtime.availability === "unavailable" ? "unavailable" : "bounded",
    },
    profiles,
  };
};
