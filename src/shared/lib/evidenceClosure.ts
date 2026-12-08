import type { GuidedWorkSessionClosureState, GuidedWorkSessionEvidence } from "@/shared/lib/model";

export const guidedSessionClosureLabels: Record<GuidedWorkSessionClosureState, string> = {
  "needs-review": "Needs review",
  accepted: "Accepted",
  "follow-up": "Needs follow-up",
  rejected: "Rejected",
};

export const getGuidedSessionClosureState = (session: GuidedWorkSessionEvidence): GuidedWorkSessionClosureState =>
  session.closureState ?? "needs-review";

export const isGuidedSessionClosureOpen = (session: GuidedWorkSessionEvidence) => {
  const state = getGuidedSessionClosureState(session);
  return state === "needs-review" || state === "follow-up";
};

export const isGuidedSessionAcceptedEvidence = (session: GuidedWorkSessionEvidence) =>
  session.status !== "archived" && getGuidedSessionClosureState(session) === "accepted";
