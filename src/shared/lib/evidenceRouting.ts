import type {
  GuidedWorkSessionClosureState,
  GuidedWorkSessionEvidence,
  GuidedWorkSessionRoutingState,
  Project,
  ReviewQueueItem,
} from "@/shared/lib/model";

export const guidedSessionRoutingLabels: Record<GuidedWorkSessionRoutingState, string> = {
  "not-routed": "Awaiting routing",
  "release-proof": "Release proof",
  "review-follow-up": "Review follow-up",
  "audit-only": "Audit only",
};

export const guidedSessionRoutingDescriptions: Record<GuidedWorkSessionRoutingState, string> = {
  "not-routed": "This evidence is waiting for an explicit closure decision before it influences project state.",
  "release-proof": "Accepted evidence now counts as project proof and can support release/readiness decisions.",
  "review-follow-up": "A reviewable follow-up was created so the next operator can resolve the remaining work.",
  "audit-only": "Rejected evidence stays in the audit trail, but it does not become project truth or release proof.",
};

export const routingStateForGuidedSessionClosure = (
  closureState: GuidedWorkSessionClosureState,
): GuidedWorkSessionRoutingState => {
  if (closureState === "accepted") return "release-proof";
  if (closureState === "follow-up") return "review-follow-up";
  if (closureState === "rejected") return "audit-only";
  return "not-routed";
};

export const getGuidedSessionRoutingState = (
  session: GuidedWorkSessionEvidence,
): GuidedWorkSessionRoutingState =>
  session.routingState ?? routingStateForGuidedSessionClosure(session.closureState ?? "needs-review");

export const guidedSessionFollowUpReviewId = (sessionId: string) =>
  `rq-guided-session-follow-up-${sessionId}`;

export const guidedSessionHistoryEntryId = (sessionId: string) =>
  `guided-session:${sessionId}`;

export const guidedSessionReviewQueueLink = (projectId: string, sessionId: string) =>
  `/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(guidedSessionFollowUpReviewId(sessionId))}`;

export const guidedSessionHistoryLink = (projectId: string, sessionId: string) =>
  `/projects/${projectId}/history?entryId=${encodeURIComponent(guidedSessionHistoryEntryId(sessionId))}`;

export const getGuidedSessionIdFromFollowUpReviewItem = (item?: ReviewQueueItem) => {
  if (!item) return undefined;
  if (item.linkedGuidedSessionId) return item.linkedGuidedSessionId;
  const prefix = "rq-guided-session-follow-up-";
  return item.id.startsWith(prefix) ? item.id.slice(prefix.length) : undefined;
};

export const getGuidedSessionForFollowUpReviewItem = (
  project: Pick<Project, "guidedWorkSessions"> | undefined,
  item?: ReviewQueueItem,
) => {
  const sessionId = getGuidedSessionIdFromFollowUpReviewItem(item);
  return sessionId ? project?.guidedWorkSessions?.find((session) => session.id === sessionId) : undefined;
};

export const buildGuidedSessionRoutingNote = (
  closureState: GuidedWorkSessionClosureState,
  closureNote?: string,
) => {
  const routingState = routingStateForGuidedSessionClosure(closureState);
  const note = closureNote?.trim();
  const suffix = note ? ` Operator note: ${note}` : "";
  return `${guidedSessionRoutingDescriptions[routingState]}${suffix}`;
};

export const createGuidedSessionFollowUpReviewItem = (
  projectId: string,
  session: GuidedWorkSessionEvidence,
  now: string,
  closureNote?: string,
  existing?: ReviewQueueItem,
): ReviewQueueItem => {
  const completed = `${session.completedChecklistIds.length}/${session.checklist.length}`;
  const note = closureNote?.trim() || "No closure note provided.";

  return {
    ...(existing ?? {}),
    id: existing?.id ?? guidedSessionFollowUpReviewId(session.id),
    projectId,
    type: "task candidate",
    title: `Follow up guided evidence: ${session.title}`,
    description: [
      `Resolve the follow-up from guided work session "${session.title}".`,
      `Checklist completion: ${completed}.`,
      `Evidence note: ${session.evidenceNote}`,
      `Closure note: ${note}`,
    ].join(" "),
    priority: "important",
    source: "Project History evidence routing",
    confidence: Math.min(95, 68 + session.completedChecklistIds.length * 5),
    evidenceStrength: session.completedChecklistIds.length === session.checklist.length ? "strong" : "medium",
    verificationState: "needs evidence",
    suggestedAction: `Open ${session.route || "the linked workspace route"}, resolve the follow-up, then close this review item before treating the evidence as release proof.`,
    availableActions: ["accept", "edit", "reject", "convert"],
    attribution: {
      createdBy: "human",
      originalInput: session.evidenceNote,
      approvalState: existing?.attribution?.approvalState ?? "pending",
    },
    createdAt: existing?.createdAt ?? now,
    linkedGuidedSessionId: session.id,
    linkedHistoryEntryId: guidedSessionHistoryEntryId(session.id),
    returnRoute: guidedSessionHistoryLink(projectId, session.id),
  };
};
