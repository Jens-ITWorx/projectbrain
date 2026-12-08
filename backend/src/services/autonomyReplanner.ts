import type { AutonomyRoadmapItem, AutonomyState } from "../repositories/autonomyRepository.js";
import { hasAutonomyDeliveryCompletionEvidence, type ProtectedSourceReviewEvidence } from "../repositories/autonomyCompletionEvidence.js";

export type DeliveryRealitySignal = {
  itemId: string;
  deliveryId: string;
  status: string;
  headSha?: string;
  branch?: string;
  baseBranch?: string;
  mergeCommitSha?: string;
  validationEvidence?: { provider?: string; conclusion?: string; headSha?: string };
  sourceReviewEvidence?: ProtectedSourceReviewEvidence;
  pullRequestNumber?: number;
  mergedAt?: string;
  supersededBy?: string;
  externalUnavailable?: boolean;
  branchMissing?: boolean;
};

export type ReplanResult = { state: AutonomyState; changed: boolean; completedExternally: string[]; repairItems: string[]; waitingItems: string[]; reasons: string[] };

const terminalDelivery = new Set(["merged", "verified", "released"]);

const recoveryItem = (item: AutonomyRoadmapItem, signal: DeliveryRealitySignal): AutonomyRoadmapItem => ({
  id: `recovery:${item.id}:${signal.deliveryId}`,
  title: `Herstel en herplan: ${item.title}`,
  instruction: signal.supersededBy ? `Delivery ${signal.deliveryId} is vervangen door ${signal.supersededBy}. Inspecteer de nieuwe werkelijkheid en hervat alleen wat nog ontbreekt.` : `Herstel ${item.title} op basis van de actuele repository- en deliverytoestand.`,
  source: "recovery",
  createdAt: new Date().toISOString(),
  status: "pending",
  attempts: 0,
  priority: Math.min(100, (item.priority ?? 50) + 10),
  scope: item.scope === "future" ? "future" : item.scope ?? "committed",
  risk: item.risk,
  releaseBlocking: item.releaseBlocking,
  touchedPaths: item.touchedPaths,
  domain: item.domain,
  dependsOn: item.dependsOn,
});

/** Reconcile durable plan state with observed delivery truth without discarding valid work. */
export const reconcileAutonomyPlan = (state: AutonomyState, signals: DeliveryRealitySignal[]): ReplanResult => {
  const next = structuredClone(state) as AutonomyState;
  const completedExternally: string[] = [];
  const repairItems: string[] = [];
  const waitingItems: string[] = [];
  const reasons: string[] = [];
  let changed = false;
  for (const signal of signals) {
    const item = next.roadmap?.phases.flatMap((phase) => phase.items).find((candidate) => candidate.id === signal.itemId);
    if (!item || (item.status === "completed" && !signal.supersededBy)) continue;
    if (signal.supersededBy) {
      item.supersededBy = signal.supersededBy;
      item.lastError = `Delivery ${signal.deliveryId} is superseded by ${signal.supersededBy}; the remaining objective is being replanned.`;
      item.status = "completed";
      const phase = next.roadmap?.phases.find((candidate) => candidate.items.some((candidateItem) => candidateItem.id === item.id));
      if (phase && !phase.items.some((candidate) => candidate.id === `recovery:${item.id}:${signal.deliveryId}`)) { const repair = recoveryItem(item, signal); phase.items.push(repair); repairItems.push(repair.id); }
      reasons.push(`${item.title} was superseded; a bounded recovery item was added.`);
      changed = true;
      continue;
    }
    const completionEvidence = {
      status: signal.status,
      headSha: signal.headSha,
      branch: signal.branch,
      baseBranch: signal.baseBranch,
      validationEvidence: signal.validationEvidence,
      sourceReviewEvidence: signal.sourceReviewEvidence,
      pullRequest: { number: signal.pullRequestNumber, mergeCommitSha: signal.mergeCommitSha, mergedAt: signal.mergedAt },
    };
    const externallyComplete = hasAutonomyDeliveryCompletionEvidence(completionEvidence);
    if (externallyComplete) {
      item.status = "completed";
      item.lastResult = `Delivery ${signal.deliveryId} has an exact-head trusted merge receipt outside the current executor lease.`;
      const proofReference = signal.sourceReviewEvidence?.policySha256 ?? signal.validationEvidence?.headSha;
      item.completionEvidence = [...new Set([...(item.completionEvidence ?? []), `delivery:${signal.deliveryId}`, `gitea:auto:head:${signal.headSha}`, `gitea:auto:merge:${signal.mergeCommitSha}`, ...(proofReference ? [`gitea:auto:validation:${proofReference}`] : [])])];
      delete item.lastError;
      delete item.waitingExternal;
      completedExternally.push(item.id);
      reasons.push(`${item.title} was preserved as completed from repository/delivery evidence.`);
      changed = true;
      if (next.activeLease?.itemId === item.id) delete next.activeLease;
      continue;
    }
    if (terminalDelivery.has(signal.status)) {
      const message = `Delivery ${signal.deliveryId} is merged but has no trusted exact-head completion receipt; it will not be retried or marked complete.`;
      if (!item.waitingExternal || item.lastError !== message || item.status !== "pending") {
        item.waitingExternal = true;
        item.lastError = message;
        item.status = "pending";
        if (next.activeLease?.itemId === item.id) delete next.activeLease;
        changed = true;
      }
      waitingItems.push(item.id);
      reasons.push(`${item.title} is waiting for trusted merge-completion evidence.`);
      continue;
    }
    if (signal.externalUnavailable) {
      const message = `External dependency for ${signal.deliveryId} is unavailable; it will be reconsidered when the dependency recovers.`;
      if (!item.waitingExternal || item.lastError !== message || item.status !== "pending") {
        item.waitingExternal = true;
        item.lastError = message;
        item.status = "pending";
        changed = true;
      }
      waitingItems.push(item.id);
      reasons.push(`${item.title} is waiting on an external dependency, not a human decision.`);
      continue;
    }
    if (item.waitingExternal && ["draft", "awaiting_approval", "approved", "executing", "validating", "pull_request_open"].includes(signal.status)) {
      item.waitingExternal = false;
      delete item.lastError;
      if (item.status === "blocked") item.status = "pending";
      reasons.push(`${item.title} is claimable again because the external dependency responded.`);
      changed = true;
    }
    if (signal.branchMissing) {
      item.lastError = `The delivery branch for ${signal.deliveryId} disappeared; ProjectBrain will replan on the next safe claim.`;
      item.status = "pending";
      delete item.deliveryId;
      if (next.activeLease?.itemId === item.id) delete next.activeLease;
      reasons.push(`${item.title} will be repaired from the current repository state.`);
      changed = true;
    }
  }
  if (changed && next.roadmap) {
    const remaining = next.roadmap.phases.some((phase) => phase.items.some((item) => item.status !== "completed" && item.scope !== "future" && item.scope !== "stretch"));
    next.roadmap.status = remaining ? "active" : "completed";
    if (!remaining) { next.roadmap.completedAt = new Date().toISOString(); next.status = "completed"; }
    else if (next.enabled) next.status = "running";
  }
  return { state: next, changed, completedExternally, repairItems, waitingItems, reasons };
};
