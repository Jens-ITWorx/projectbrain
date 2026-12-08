const HUMAN_BLOCKER_PATTERNS = [
  /credential(?:s)?\s+(?:are\s+)?required/i,
  /missing\s+(?:credential|secret|token)/i,
  /secret\s+(?:is\s+)?required/i,
  /token\s+(?:is\s+)?required/i,
  /authentication\s+(?:is\s+)?required/i,
  /authorization\s+(?:is\s+)?required/i,
  /permission\s+(?:is\s+)?required/i,
  /approval\s+(?:is\s+)?required/i,
  /requires\s+(?:owner|user|human)\s+(?:approval|authorization|decision|input|choice)/i,
  /owner\s+(?:decision|input|choice)\s+(?:is\s+)?required/i,
  /human\s+(?:decision|input)\s+(?:is\s+)?required/i,
  /product\s+decision\s+(?:is\s+)?required/i,
  /scope\s+decision\s+(?:is\s+)?required/i,
  /choose\s+between\s+.+\s+and\s+.+/i,
  /destructive\s+(?:change|operation|action|risk)/i,
  /irreversible\s+(?:change|operation|action|risk)/i,
];

const RETRYABLE_BLOCKER_PATTERNS = [
  /timeout/i,
  /timed\s+out/i,
  /temporar(?:y|ily)/i,
  /transient/i,
  /network/i,
  /connection\s+(?:reset|refused|failed|closed)/i,
  /rate\s*limit/i,
  /provider/i,
  /runner/i,
  /ci\s+(?:failed|failure|busy|unavailable)/i,
  /validation\s+(?:failed|failure|unavailable)/i,
  /gitea\s+(?:failed|failure|unavailable|busy)/i,
  /service\s+unavailable/i,
  /bad\s+gateway/i,
  /gateway\s+timeout/i,
  /http\s+5\d\d/i,
  /non-https/i,
  /bootstrap/i,
];

/**
 * Classify a blocker from durable evidence, not from model preference.
 *
 * The requested kind is kept for API compatibility and telemetry, but it may
 * not override the server-side safety classifier. This prevents a model from
 * turning an infrastructure problem into a human chore, while still ensuring
 * that explicit credentials/authorization/destructive decisions fail closed.
 */
export const classifyAutonomyBlocker = (summary: string, _requested?: "human" | "retryable") => {
  const clauses = summary.split(/[.!?;,\n]|\b(?:but|however|and|maar|en)\b/i);
  const humanEvidence = clauses.some((clause) => HUMAN_BLOCKER_PATTERNS.some((pattern) => {
    const match = pattern.exec(clause);
    if (!match) return false;
    const prefix = clause.slice(0, match.index);
    return !/\b(?:no|not|without|geen|niet)\b(?!\s+only)[^;.!?]*$/i.test(prefix);
  }));
  if (humanEvidence) return "human" as const;

  const retryableEvidence = RETRYABLE_BLOCKER_PATTERNS.some((pattern) => pattern.test(summary));
  if (retryableEvidence) return "retryable" as const;

  // Unknown operational failures remain retryable. Human attention is a scarce
  // product state and must only be created by positive human-decision evidence.
  return "retryable" as const;
};

export const recoverStoredBlockerKind = (reason: string, storedKind: string) =>
  storedKind === "retryable" || (/\b(?:ci|validation|lint|dependency|sequencing|bootstrap|runner|network|provider)\b/i.test(reason) && classifyAutonomyBlocker(reason) === "retryable")
    ? "retryable" as const : "human" as const;

export const autonomyRetryDelayMinutes = (failureCount: number) => {
  const step = Math.max(0, Math.min(6, failureCount - 1));
  return Math.min(1_440, 15 * (2 ** step));
};
