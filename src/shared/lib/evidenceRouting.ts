import type {
  GuidedWorkSessionClosureState,
  GuidedWorkSessionEvidence,
  GuidedWorkSessionRoutingState,
  Project,
  ReviewQueueItem,
} from "@/shared/lib/model";

export const guidedSessionRoutingLabels: Record<GuidedWorkSessionRoutingState, string> = {
  "not-routed": "Wacht op routering",
  "release-proof": "Releasebewijs",
  "review-follow-up": "Opvolging beoordelen",
  "audit-only": "Alleen audit",
};

export const guidedSessionRoutingDescriptions: Record<GuidedWorkSessionRoutingState, string> = {
  "not-routed": "Dit bewijs wacht op een expliciete afsluitbeslissing voordat het de projecttoestand beïnvloedt.",
  "release-proof": "Goedgekeurd bewijs telt nu als projectbewijs en kan release- en gereedheidsbeslissingen ondersteunen.",
  "review-follow-up": "Er is een te beoordelen opvolging gemaakt zodat de volgende operator het resterende werk kan afhandelen.",
  "audit-only": "Afgewezen bewijs blijft in het auditspoor, maar wordt geen vastgestelde projectkennis of releasebewijs.",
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
  const suffix = note ? ` Notitie van operator: ${note}` : "";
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
  const note = closureNote?.trim() || "Geen afsluitnotitie opgegeven.";

  return {
    ...(existing ?? {}),
    id: existing?.id ?? guidedSessionFollowUpReviewId(session.id),
    projectId,
    type: "task candidate",
    title: `Begeleid bewijs opvolgen: ${session.title}`,
    description: [
      `Handel de opvolging af van de begeleide werksessie "${session.title}".`,
      `Checklist voltooid: ${completed}.`,
      `Bewijsnotitie: ${session.evidenceNote}`,
      `Afsluitnotitie: ${note}`,
    ].join(" "),
    priority: "important",
    source: "Bewijsroutering in projectgeschiedenis",
    confidence: Math.min(95, 68 + session.completedChecklistIds.length * 5),
    evidenceStrength: session.completedChecklistIds.length === session.checklist.length ? "strong" : "medium",
    verificationState: "needs evidence",
    suggestedAction: `Open ${session.route || "de gekoppelde werkruimteroute"}, handel de opvolging af en sluit dan dit beoordelingsitem voordat je het bewijs als releasebewijs behandelt.`,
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
