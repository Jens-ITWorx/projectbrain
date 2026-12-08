import type { CanonicalLifecycle } from "@projectbrain/contracts";
import type { AutonomyState } from "../repositories/autonomyRepository.js";

/**
 * Backend counterpart of the shared lifecycle contract. The durable autonomy
 * state remains the source of truth; this function only projects it into the
 * finite vocabulary exposed to portfolio and operational consumers.
 */
export const canonicalLifecycleFromAutonomy = (state: AutonomyState, now = Date.now()): CanonicalLifecycle => {
  if (state.blocker?.kind === "human") return "needs_user";
  if (state.blocker?.kind === "retryable" && state.enabled) return "recovering";
  if (state.enabled && state.activeLease && Date.parse(state.activeLease.expiresAt) > now) return "running";
  if (state.enabled && state.roadmap?.phases.some((phase) => phase.items.some((item) => item.status !== "completed" && item.scope !== "future" && item.scope !== "stretch" && item.waitingExternal))) return "waiting";
  if (state.status === "completed" || state.roadmap?.status === "completed") return "done";
  if (state.status === "blocked") return "failed";
  return "ready";
};
