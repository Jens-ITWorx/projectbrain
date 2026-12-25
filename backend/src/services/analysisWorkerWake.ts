import type { AppEnv } from "../config/env.js";

const WAKE_TIMEOUT_MS = 1_000;

/**
 * Readers treat the worker heartbeat as fresh for this long. The worker writes
 * it on its own timer (ANALYSIS_WORKER_HEARTBEAT_WRITE_MS), independent of how
 * long it sleeps between job polls, so idle polling can back off far beyond it.
 */
export const ANALYSIS_WORKER_HEARTBEAT_FRESH_MS = 30_000;
export const ANALYSIS_WORKER_HEARTBEAT_WRITE_MS = 15_000;
// An embedded worker is observed in-process by every reader in that process,
// so its database row only needs to change with its state and stay below the
// 300 s analysis stale window for out-of-process readers (diagnostics, CLI).
export const EMBEDDED_ANALYSIS_WORKER_HEARTBEAT_WRITE_MS = 4 * 60_000;

// Set by an embedded worker running in this process; then a wake is a direct
// call instead of an HTTP round trip, and liveness is read from memory.
type InProcessAnalysisWorker = { wake: () => void; isAlive: () => boolean };
let inProcessWorker: InProcessAnalysisWorker | undefined;
export const registerInProcessAnalysisWorker = (worker: InProcessAnalysisWorker | undefined) => {
  inProcessWorker = worker;
};
export const inProcessAnalysisWorkerIsAlive = () => Boolean(inProcessWorker?.isAlive());

export const analysisWorkerHeartbeatIsFresh = (lastSeenAt: Date | undefined | null, now = Date.now()) =>
  inProcessAnalysisWorkerIsAlive() || Boolean(lastSeenAt && now - lastSeenAt.getTime() < ANALYSIS_WORKER_HEARTBEAT_FRESH_MS);

export const analysisWorkerWakeUrl = (env: Pick<AppEnv, "PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL" | "PROJECTBRAIN_ANALYSIS_WORKER_PORT">) =>
  env.PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL ?? `http://127.0.0.1:${env.PROJECTBRAIN_ANALYSIS_WORKER_PORT}/wake`;

/**
 * Best-effort nudge so the worker claims a new job immediately instead of on
 * its next (backed-off) poll. Failure is harmless: the worker still polls.
 */
export const wakeAnalysisWorker = (env: Pick<AppEnv, "PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL" | "PROJECTBRAIN_ANALYSIS_WORKER_PORT" | "NODE_ENV">) => {
  if (inProcessWorker) { inProcessWorker.wake(); return; }
  if (env.NODE_ENV === "test") return;
  void fetch(analysisWorkerWakeUrl(env), { method: "POST", signal: AbortSignal.timeout(WAKE_TIMEOUT_MS) }).catch(() => undefined);
};

/** Next idle sleep: double the previous one, bounded by the configured range. */
export const nextIdleSleepMs = (previousMs: number, minMs: number, maxMs: number) =>
  Math.min(Math.max(minMs, maxMs), Math.max(minMs, previousMs * 2));
