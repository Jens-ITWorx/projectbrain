import type { AppEnv } from "../config/env.js";

const WAKE_TIMEOUT_MS = 1_000;

export const analysisWorkerWakeUrl = (env: Pick<AppEnv, "PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL" | "PROJECTBRAIN_ANALYSIS_WORKER_PORT">) =>
  env.PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL ?? `http://127.0.0.1:${env.PROJECTBRAIN_ANALYSIS_WORKER_PORT}/wake`;

/**
 * Best-effort nudge so the worker claims a new job immediately instead of on
 * its next (backed-off) poll. Failure is harmless: the worker still polls.
 */
export const wakeAnalysisWorker = (env: Pick<AppEnv, "PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL" | "PROJECTBRAIN_ANALYSIS_WORKER_PORT" | "NODE_ENV">) => {
  if (env.NODE_ENV === "test") return;
  void fetch(analysisWorkerWakeUrl(env), { method: "POST", signal: AbortSignal.timeout(WAKE_TIMEOUT_MS) }).catch(() => undefined);
};

/** Next idle sleep: double the previous one, bounded by the configured range. */
export const nextIdleSleepMs = (previousMs: number, minMs: number, maxMs: number) =>
  Math.min(Math.max(minMs, maxMs), Math.max(minMs, previousMs * 2));
