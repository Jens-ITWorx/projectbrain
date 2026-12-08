import type { Project } from "@/shared/lib/model";
import { getGuidedSessionRoutingState } from "@/shared/lib/evidenceRouting";
import { reviewDecisionReceiptHistoryLink } from "@/shared/lib/reviewDecisionReceipt";
import {
  getProjectReleaseReadiness,
  releaseOperatorSmokeCommand,
  releaseValidationCommands,
  type ReleaseGateStatus,
} from "@/shared/lib/releaseReadiness";

export type ReleaseEvidenceLaneStatus = "ready" | "watch" | "blocked";

export interface ReleaseEvidenceLaneItem {
  id: string;
  label: string;
  detail: string;
  status: ReleaseEvidenceLaneStatus;
  route: string;
  routeContext: string;
  metric: string;
  actionLabel: string;
  actionDetail: string;
}

export interface ReleaseEvidenceLane {
  verdict: "ready" | "watch" | "blocked";
  verdictLabel: string;
  summary: string;
  items: ReleaseEvidenceLaneItem[];
  validationCommands: string[];
}

const toLaneStatus = (status: ReleaseGateStatus): ReleaseEvidenceLaneStatus => {
  if (status === "pass") return "ready";
  if (status === "block") return "blocked";
  return "watch";
};

const compactList = (items: string[], fallback: string) => {
  const unique = Array.from(new Set(items.filter(Boolean)));
  if (!unique.length) return fallback;
  return unique.slice(0, 3).join(", ");
};

export const buildReleaseEvidenceLane = (project: Project): ReleaseEvidenceLane => {
  const readiness = getProjectReleaseReadiness(project);
  const latestReceipt = project.reviewDecisionReceipts?.[0];
  const releaseProofSessions = (project.guidedWorkSessions ?? []).filter(
    (session) => getGuidedSessionRoutingState(session) === "release-proof",
  );
  const followUpSessions = (project.guidedWorkSessions ?? []).filter(
    (session) => getGuidedSessionRoutingState(session) === "review-follow-up",
  );
  const acceptedFeedback = (project.codexExecutionFeedback ?? []).filter(
    (feedback) => !feedback.archived && feedback.evidenceStatus === "accepted",
  );
  const openFeedback = (project.codexExecutionFeedback ?? []).filter(
    (feedback) => !feedback.archived && ["draft", "needs-review"].includes(feedback.evidenceStatus),
  );
  const activeSessionPacks = (project.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const activeHandoffs = (project.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
  const activeValidationCommands = Array.from(new Set([
    ...releaseValidationCommands,
    ...activeSessionPacks.flatMap((pack) => pack.validationPlan.requiredCommands),
    ...activeHandoffs.flatMap((handoff) => handoff.validationMatrix.map((item) => item.command)),
  ]));

  const items: ReleaseEvidenceLaneItem[] = [
    {
      id: "decision-receipts",
      label: "Review decisions",
      detail: latestReceipt
        ? `Latest: ${latestReceipt.summary}`
        : "No saved Review Queue decision receipt yet.",
      status: latestReceipt ? "ready" : "watch",
      route: latestReceipt
        ? reviewDecisionReceiptHistoryLink(project.id, latestReceipt.id)
        : `/projects/${project.id}/review-queue`,
      routeContext: latestReceipt ? "Exact saved History receipt" : "Review Queue truth gate",
      metric: `${project.reviewDecisionReceipts?.length ?? 0} receipt(s)`,
      actionLabel: latestReceipt ? "Open latest receipt" : "Review pending decisions",
      actionDetail: latestReceipt
        ? "Reopen the saved decision proof before using the outcome as release evidence."
        : "Accept, edit, merge, convert or reject review candidates before treating them as project truth.",
    },
    {
      id: "release-proof",
      label: "Release proof",
      detail: releaseProofSessions.length
        ? compactList(releaseProofSessions.map((session) => session.title), "Accepted guided evidence is available.")
        : followUpSessions.length
          ? "Guided evidence exists, but follow-up review still needs closure."
          : "No guided evidence has been accepted as release proof yet.",
      status: releaseProofSessions.length ? "ready" : followUpSessions.length ? "blocked" : "watch",
      route: followUpSessions.length
        ? `/projects/${project.id}/review-queue?reviewItemId=${encodeURIComponent(followUpSessions[0].routedEntityIds?.[0] ?? followUpSessions[0].id)}`
        : `/projects/${project.id}/history?proofFilter=release-proof`,
      routeContext: followUpSessions.length ? "Routed Review Queue follow-up" : "History release-proof filter",
      metric: `${releaseProofSessions.length} proof item(s)`,
      actionLabel: releaseProofSessions.length ? "Inspect release proof" : followUpSessions.length ? "Resolve proof follow-up" : "Capture release proof",
      actionDetail: releaseProofSessions.length
        ? "Open History and inspect accepted guided evidence before continuing."
        : followUpSessions.length
          ? "Close the routed follow-up in Review Queue so the evidence can become release proof."
          : "Run a guided work session and save evidence before relying on this project for release.",
    },
    {
      id: "execution-feedback",
      label: "Execution feedback",
      detail: acceptedFeedback.length
        ? compactList(acceptedFeedback.map((feedback) => feedback.title), "Accepted execution feedback exists.")
        : openFeedback.length
          ? "Execution feedback exists but needs review before it is release evidence."
          : "No accepted execution feedback has been captured.",
      status: acceptedFeedback.length ? "ready" : openFeedback.length ? "blocked" : "watch",
      route: acceptedFeedback.length
        ? `/projects/${project.id}/execution-feedback?feedbackId=${encodeURIComponent(acceptedFeedback[0].id)}&evidenceStatus=accepted`
        : openFeedback.length
          ? `/projects/${project.id}/execution-feedback?feedbackId=${encodeURIComponent(openFeedback[0].id)}&evidenceStatus=${encodeURIComponent(openFeedback[0].evidenceStatus)}`
          : `/projects/${project.id}/execution-feedback?intent=capture`,
      routeContext: acceptedFeedback.length ? "Accepted execution evidence" : openFeedback.length ? "Open execution feedback review" : "Execution feedback capture",
      metric: `${acceptedFeedback.length} accepted`,
      actionLabel: acceptedFeedback.length ? "Inspect accepted feedback" : openFeedback.length ? "Review execution feedback" : "Capture execution feedback",
      actionDetail: acceptedFeedback.length
        ? "Open accepted Codex output evidence and confirm unresolved issues are understood."
        : openFeedback.length
          ? "Review open feedback before it can support current project state."
          : "Paste or import execution output after the next build pass.",
    },
    {
      id: "validation-evidence",
      label: "Validation evidence",
      detail: `Expected release validation: ${activeValidationCommands.slice(0, 4).join(", ")}.`,
      status: readiness.blockingGates.length ? "blocked" : readiness.watchGates.length ? "watch" : "ready",
      route: `/projects/${project.id}/build-loop#validation-evidence`,
      routeContext: "Build Loop validation evidence",
      metric: `${activeValidationCommands.length} command(s)`,
      actionLabel: readiness.blockingGates.length ? "Fix blocking validation" : readiness.watchGates.length ? "Run validation set" : "Keep validation current",
      actionDetail: readiness.blockingGates.length
        ? "Open Build Loop and resolve blockers before treating validation as release evidence."
        : readiness.watchGates.length
          ? "Run the listed commands and capture the result in History or execution feedback."
          : "Re-run validation after the next code or configuration change.",
    },
    {
      id: "operator-browser-proof",
      label: "Operator browser proof",
      detail: "Release evidence lane click-through and review decision receipt recovery must both pass against the deployed URL.",
      status: "watch",
      route: `/projects/${project.id}/runtime#release-evidence`,
      routeContext: "Runtime release evidence checklist",
      metric: "2 browser proofs",
      actionLabel: "Run operator smoke",
      actionDetail: `Run ${releaseOperatorSmokeCommand} and capture the PASS output as release evidence before tagging.`,
    },
    {
      id: "release-gates",
      label: "Release gates",
      detail: readiness.blockingGates.length
        ? compactList(readiness.blockingGates.map((gate) => gate.label), "Blocking gates need attention.")
        : readiness.watchGates.length
          ? compactList(readiness.watchGates.map((gate) => gate.label), "Watch gates need attention.")
          : "Project release gates are on track.",
      status: toLaneStatus(readiness.verdict === "release-track" ? "pass" : readiness.verdict === "blocked" ? "block" : "watch"),
      route: `/projects/${project.id}/build-loop#release-gates`,
      routeContext: "Build Loop RC release gate",
      metric: `${readiness.score}%`,
      actionLabel: readiness.blockingGates.length ? "Open blocking gates" : readiness.watchGates.length ? "Review watch gates" : "Continue controlled delivery",
      actionDetail: readiness.blockingGates.length
        ? "Open Build Loop and work the blocking release gates from highest impact first."
        : readiness.watchGates.length
          ? "Review watch gates and decide whether to fix, defer or document them."
          : "Proceed with the next controlled build or release step.",
    },
  ];

  const blockedCount = items.filter((item) => item.status === "blocked").length;
  const watchCount = items.filter((item) => item.status === "watch").length;
  const readyCount = items.filter((item) => item.status === "ready").length;
  const verdict: ReleaseEvidenceLane["verdict"] = blockedCount ? "blocked" : watchCount ? "watch" : "ready";

  return {
    verdict,
    verdictLabel: verdict === "ready" ? "Evidence ready" : verdict === "blocked" ? "Evidence blocked" : "Evidence watch",
    summary: `${readyCount} ready, ${watchCount} watch, ${blockedCount} blocked evidence signal(s).`,
    items,
    validationCommands: activeValidationCommands,
  };
};
