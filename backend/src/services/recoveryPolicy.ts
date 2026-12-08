export type RecoveryStage = "retry" | "cooldown" | "alternate_recovery" | "escalated";

export type RecoveryDecision = {
  stage: RecoveryStage;
  attempt: number;
  retryable: boolean;
  exhausted: boolean;
  retryAfterMinutes?: number;
  reason: string;
};

/**
 * A bounded recovery ladder. The counter is durable and the wall-clock limit
 * is evaluated on every transition, so a technical blocker cannot remain in a
 * retry loop indefinitely.
 */
export const decideRecovery = (input: {
  failureCount: number;
  recoveryAttempts?: number;
  recoveryStartedAt?: string;
  maxRecoveryMinutes: number;
  now?: number;
}): RecoveryDecision => {
  const now = input.now ?? Date.now();
  const attempt = Math.max(1, Math.trunc(input.recoveryAttempts ?? input.failureCount ?? 1));
  const startedAt = input.recoveryStartedAt ? Date.parse(input.recoveryStartedAt) : Number.NaN;
  const overWallClockBudget = Number.isFinite(startedAt)
    && now - startedAt >= Math.max(15, input.maxRecoveryMinutes) * 60_000;
  if (overWallClockBudget || attempt >= 6) {
    return { stage: "escalated", attempt, retryable: false, exhausted: true, reason: overWallClockBudget ? "recovery_wall_clock_limit" : "recovery_attempt_limit" };
  }
  if (attempt === 5) return { stage: "alternate_recovery", attempt, retryable: true, exhausted: false, retryAfterMinutes: 5, reason: "alternate_recovery_required" };
  if (attempt === 3) return { stage: "cooldown", attempt, retryable: true, exhausted: false, retryAfterMinutes: 60, reason: "cooldown_after_repeated_failure" };
  return { stage: "retry", attempt, retryable: true, exhausted: false, retryAfterMinutes: Math.min(1_440, 15 * (2 ** Math.max(0, attempt - 1))), reason: "automatic_retry" };
};
