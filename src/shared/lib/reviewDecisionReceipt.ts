import type {
  GuidedWorkSessionEvidence,
  ID,
  ReviewDecisionReceiptAction,
  ReviewDecisionReceiptMode,
  ReviewDecisionReceiptRecord,
  ReviewDecisionReceiptRoute,
  ReviewQueueItem,
} from "@/shared/lib/model";
import { guidedSessionHistoryLink } from "@/shared/lib/evidenceRouting";

export type {
  ReviewDecisionReceiptAction,
  ReviewDecisionReceiptMode,
  ReviewDecisionReceiptRoute,
};

export type ReviewDecisionReceipt = ReviewDecisionReceiptRecord;

type BuildReviewDecisionReceiptInput = {
  projectId: ID;
  item: ReviewQueueItem;
  action: ReviewDecisionReceiptAction;
  decisionDetail?: string;
  mode: ReviewDecisionReceiptMode;
  guidedSession?: GuidedWorkSessionEvidence;
  backendMessages?: string[];
  materializedTruthId?: ID;
  projectUpdateId?: ID;
  appliedProjectUpdateId?: ID;
  initiativeFeatureId?: ID;
};

export type ReviewActionClarity = {
  action: ReviewDecisionReceiptAction;
  label: string;
  outcome: string;
  persistence: string;
  truthImpact: string;
  receiptImpact: string;
  historyImpact: string;
  riskLevel: "low" | "medium" | "high";
  warning: string;
  requiresInput?: string;
};

const decisionStatusLabel: Record<ReviewDecisionReceiptAction, string> = {
  Accept: "Accepted",
  Edit: "Edited, still review-gated",
  Reject: "Rejected",
  Merge: "Merged",
  Convert: "Converted",
};

const actionCreatesTruth = (action: ReviewDecisionReceiptAction) =>
  action === "Accept" || action === "Merge" || action === "Convert";

const areaForReviewType = (item: ReviewQueueItem) => {
  if (item.type.includes("feature") || item.type === "initiative") return "Feature Map";
  if (item.type.includes("bug")) return "Bugs";
  if (item.type.includes("task")) return "Tasks";
  if (item.type.includes("decision")) return "Decisions";
  if (item.type.includes("memory")) return "Memory Rules";
  if (item.type.includes("documentation")) return "Documentation";
  if (item.type.includes("architecture")) return "Architecture";
  if (item.type.includes("risk")) return "Risks";
  if (item.type.includes("question")) return "Open Questions";
  if (item.type.includes("assumption")) return "Assumptions";
  return "Project Knowledge";
};

const confidenceLabelFor = (item: ReviewQueueItem) => {
  if (item.confidence >= 85 && item.evidenceStrength === "verified") return "High confidence, verified evidence";
  if (item.confidence >= 75 && (item.evidenceStrength === "strong" || item.evidenceStrength === "verified")) return "Strong confidence";
  if (item.confidence >= 60) return "Medium confidence";
  return "Needs stronger evidence";
};

const riskNoteFor = (action: ReviewDecisionReceiptAction, item: ReviewQueueItem) => {
  if (action === "Reject") return "Rejected items stay out of accepted truth and should not drive implementation.";
  if (action === "Edit") return "Edited items still need review discipline before being treated as durable project truth.";
  if (item.verificationState !== "verified") return "Decision recorded, but verification evidence should still be checked before release reliance.";
  return "Decision has enough verification context for the next operator to continue with a clear audit trail.";
};

const unique = (items: string[]) => Array.from(new Set(items.filter(Boolean)));

export const reviewDecisionReceiptHistoryEntryId = (receiptId: ID) => `decision-receipt:${receiptId}`;

export const reviewDecisionReceiptHistoryLink = (projectId: ID, receiptId: ID) =>
  `/projects/${projectId}/history?entryId=${encodeURIComponent(reviewDecisionReceiptHistoryEntryId(receiptId))}`;

export const buildReviewActionClarity = ({
  item,
  action,
  mode,
  guidedSession,
}: {
  item: ReviewQueueItem;
  action: ReviewDecisionReceiptAction;
  mode: ReviewDecisionReceiptMode;
  guidedSession?: GuidedWorkSessionEvidence;
}): ReviewActionClarity => {
  const affectedArea = areaForReviewType(item);
  const persistence =
    mode === "real-backend"
      ? "Sends the decision to the Fastify backend, reloads live review data, and saves a local receipt for operator recovery."
      : "Updates browser-local project/runtime memory and saves a local receipt for operator recovery.";
  const historyImpact = guidedSession
    ? "The receipt is saved to Project History and the linked guided evidence closure/routing is updated."
    : "The receipt is saved to Project History as a Decision receipt record.";
  const verificationWarning =
    item.verificationState === "verified"
      ? "Verification is marked as verified."
      : `Verification is ${item.verificationState}; check evidence before treating this as release proof.`;

  if (action === "Accept") {
    return {
      action,
      label: "Accept",
      outcome: `Approves this item and lets it become project truth for ${affectedArea}.`,
      persistence,
      truthImpact: `May create accepted truth and downstream project updates for ${affectedArea}.`,
      receiptImpact: "Creates a receipt that records approval, evidence strength, verification state and next safe action.",
      historyImpact,
      riskLevel: item.verificationState === "verified" ? "low" : "medium",
      warning: verificationWarning,
    };
  }

  if (action === "Edit") {
    return {
      action,
      label: "Edit",
      outcome: "Keeps the suggestion review-gated while preserving the edited reviewer draft.",
      persistence,
      truthImpact: "Does not create accepted truth yet; review discipline is still required before implementation relies on it.",
      receiptImpact: "Creates a receipt that explains the edit and keeps the item out of durable truth.",
      historyImpact,
      riskLevel: "medium",
      warning: "Use this when the direction is useful but the current wording is not safe enough to accept.",
      requiresInput: "Edit draft",
    };
  }

  if (action === "Reject") {
    return {
      action,
      label: "Reject",
      outcome: "Excludes this item from accepted project truth.",
      persistence,
      truthImpact: "No accepted truth or project update should be created from this item.",
      receiptImpact: "Creates an audit receipt showing why the item should not drive implementation.",
      historyImpact,
      riskLevel: "low",
      warning: "Rejected items remain useful as audit context, but should not become implementation scope.",
    };
  }

  if (action === "Merge") {
    return {
      action,
      label: "Merge",
      outcome: "Approves the useful part and merges it into existing project knowledge.",
      persistence,
      truthImpact: `Can update existing ${affectedArea} context instead of creating a separate new item.`,
      receiptImpact: "Creates a receipt with the merge target and evidence trail.",
      historyImpact,
      riskLevel: item.verificationState === "verified" ? "low" : "medium",
      warning: "Confirm the merge target is the right existing project object before pressing Merge.",
      requiresInput: "Merge target",
    };
  }

  return {
    action,
    label: "Convert",
    outcome: "Turns the reviewed suggestion into a concrete project artifact.",
    persistence,
    truthImpact: `Can convert this item into an executable artifact for ${affectedArea}.`,
    receiptImpact: "Creates a receipt with the conversion target and next safe action.",
    historyImpact,
    riskLevel: item.verificationState === "verified" ? "low" : "medium",
    warning: "Use Convert only when the target artifact type matches the work the next operator should execute.",
    requiresInput: "Convert target",
  };
};

export const buildReviewDecisionReceipt = ({
  projectId,
  item,
  action,
  decisionDetail,
  mode,
  guidedSession,
  backendMessages = [],
  materializedTruthId,
  projectUpdateId,
  appliedProjectUpdateId,
  initiativeFeatureId,
}: BuildReviewDecisionReceiptInput): ReviewDecisionReceipt => {
  const createdAt = new Date().toISOString();
  const receiptId = `receipt-${item.id}-${Date.now()}`;
  const statusLabel = decisionStatusLabel[action];
  const affectedArea = areaForReviewType(item);
  const detail = decisionDetail?.trim();
  const localOrBackend =
    mode === "real-backend"
      ? "Persisted through the Fastify backend."
      : "Recorded in the browser-local runtime/project memory.";

  const stateDelta = [
    `Review Queue status: ${statusLabel}.`,
    localOrBackend,
    actionCreatesTruth(action)
      ? `Can update accepted truth for ${affectedArea}.`
      : action === "Reject"
        ? "No accepted truth or project update should be created from this item."
        : "No accepted truth created yet; the item remains review-gated.",
    materializedTruthId ? `Accepted truth created: ${materializedTruthId}.` : "",
    projectUpdateId ? `Project update prepared: ${projectUpdateId}.` : "",
    appliedProjectUpdateId ? `Project update applied: ${appliedProjectUpdateId}.` : "",
    initiativeFeatureId ? `Feature Map updated from initiative sync: ${initiativeFeatureId}.` : "",
    guidedSession
      ? `Linked guided evidence closure updated from Review Queue: ${guidedSession.title}.`
      : "",
  ];

  const proofTrail = [
    `Review Queue item: ${item.id}.`,
    `Source: ${item.source}.`,
    `Evidence strength: ${item.evidenceStrength}; verification: ${item.verificationState}.`,
    detail ? `Reviewer detail: ${detail}.` : "",
    guidedSession ? `Guided evidence record: ${guidedSession.id}.` : "",
    ...backendMessages.filter(Boolean).map((message) => `Backend: ${message}`),
  ];

  const nextStep = actionCreatesTruth(action)
    ? "Continue from the updated project state: review accepted truth, then shape the next Build Loop or Repo Builder action."
    : action === "Reject"
      ? "Return to the queue or history and pick the next item that can safely become project truth."
      : "Finish the edit, re-review the item, then accept, merge or convert only when the evidence is good enough.";

  const routes: ReviewDecisionReceiptRoute[] = [
    { label: "Review Queue", route: `/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(item.id)}`, intent: "continue" },
    { label: "Workspace", route: `/projects/${projectId}/workspace`, intent: "continue" },
    { label: "Build Loop", route: `/projects/${projectId}/build-loop`, intent: "execute" },
    { label: "Project History", route: reviewDecisionReceiptHistoryLink(projectId, receiptId), intent: "audit" },
    ...(guidedSession ? [{ label: "Guided evidence", route: guidedSessionHistoryLink(projectId, guidedSession.id), intent: "audit" as const }] : []),
    ...(initiativeFeatureId ? [{ label: "Feature Map", route: `/projects/${projectId}/features`, intent: "shape" as const }] : []),
  ];

  return {
    id: receiptId,
    projectId,
    createdAt,
    mode,
    action,
    reviewItemId: item.id,
    reviewTitle: item.title,
    statusLabel,
    summary: `${statusLabel}: ${item.title}`,
    affectedAreas: unique([affectedArea, guidedSession ? "Project History" : "", initiativeFeatureId ? "Feature Map" : ""]),
    stateDelta: unique(stateDelta),
    proofTrail: unique(proofTrail),
    nextStep,
    routes,
    confidenceLabel: confidenceLabelFor(item),
    riskNote: riskNoteFor(action, item),
  };
};

export const formatReviewDecisionReceiptMarkdown = (receipt: ReviewDecisionReceipt) => [
  `# Review Decision Receipt`,
  ``,
  `Decision: ${receipt.statusLabel}`,
  `Review item: ${receipt.reviewTitle}`,
  `Review item ID: ${receipt.reviewItemId}`,
  `Mode: ${receipt.mode}`,
  `Created: ${receipt.createdAt}`,
  ``,
  `## What changed`,
  ...receipt.stateDelta.map((item) => `- ${item}`),
  ``,
  `## Affected areas`,
  ...receipt.affectedAreas.map((item) => `- ${item}`),
  ``,
  `## Proof trail`,
  ...receipt.proofTrail.map((item) => `- ${item}`),
  ``,
  `## Next safe action`,
  receipt.nextStep,
  ``,
  `## Routes`,
  ...receipt.routes.map((route) => `- ${route.label}: ${route.route}`),
].join("\n");
