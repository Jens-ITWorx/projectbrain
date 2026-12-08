import type { BrowserBridgeSession, BrowserBridgeStatus, BrowserBridgeTarget, CodexExecutionFeedback, Project } from "./model";
import { createBrowserBridgePayload, formatBrowserBridgeJson, parseBrowserBridgeResponse } from "./browserBridge";
import { buildCodexExecutionFeedback, compareFeedbackToHandoff } from "./codexExecutionFeedback";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
};

export const createProjectBrowserBridgeCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const createBrowserBridgeSession = (projectId: string, sessionPackId: string, target: BrowserBridgeTarget) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const payload = createBrowserBridgePayload(project, sessionPackId, target);
    if (!payload) return undefined;
    const now = clock();
    const session: BrowserBridgeSession = {
      id: payload.id, projectId, createdAt: now, updatedAt: now, title: payload.title,
      linkedSessionPackId: payload.linkedSessionPackId, linkedHandoffId: payload.linkedHandoffId,
      target, transferMode: payload.transferMode, status: "prepared", promptText: payload.promptText,
      payloadJson: formatBrowserBridgeJson(payload),
      notes: "No API cost browser bridge. Uses your browser session; execution evidence still requires review.",
      statusTimeline: [{ status: "prepared", at: now, note: "Browser bridge session prepared from session pack." }], archived: false,
    };
    updateProject({ ...project, browserBridgeSessions: [session, ...(project.browserBridgeSessions ?? [])], starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `browser-bridge-log-${session.id}-${now}`, projectId, timestamp: now, type: "browser-bridge", title: "Browser bridge session prepared",
      summary: `${session.title} prepared for ${target}. No API cost; user-controlled browser session; feedback remains review-gated.`,
      linkedEntityIds: [session.id, session.linkedSessionPackId, session.linkedHandoffId ?? ""].filter(Boolean), source: "Browser Companion Bridge",
    }], updatedAt: now });
    return session;
  };

  const updateBrowserBridgeSessionStatus = (projectId: string, bridgeSessionId: string, status: BrowserBridgeStatus) => {
    const project = findProject(projectId);
    const session = project?.browserBridgeSessions?.find((item) => item.id === bridgeSessionId);
    if (!project || !session) return;
    const now = clock();
    updateProject({ ...project,
      browserBridgeSessions: (project.browserBridgeSessions ?? []).map((item) => item.id === bridgeSessionId ? { ...item, status, archived: status === "archived" ? true : item.archived, updatedAt: now, statusTimeline: [...item.statusTimeline, { status, at: now, note: `Browser bridge status set to ${status}.` }] } : item),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: `browser-bridge-status-${bridgeSessionId}-${now}`, projectId, timestamp: now, type: "browser-bridge", title: `Browser bridge ${status}`, summary: `${session.title} moved to ${status}.`, linkedEntityIds: [session.id, session.linkedSessionPackId, session.linkedFeedbackId ?? ""].filter(Boolean), source: "Browser Companion Bridge" }], updatedAt: now,
    });
  };

  const pasteBrowserBridgeResponse = (projectId: string, bridgeSessionId: string, responseText: string) => {
    const project = findProject(projectId);
    const session = project?.browserBridgeSessions?.find((item) => item.id === bridgeSessionId);
    const trimmedResponse = responseText.trim();
    if (!project || !session || !trimmedResponse) return undefined;
    const now = clock();
    const nextSession: BrowserBridgeSession = { ...session, responseText: trimmedResponse, status: "response-pasted", updatedAt: now, statusTimeline: [...session.statusTimeline, { status: "response-pasted", at: now, note: "Browser response pasted back into ProjectBrain." }] };
    updateProject({ ...project, browserBridgeSessions: (project.browserBridgeSessions ?? []).map((item) => item.id === bridgeSessionId ? nextSession : item), starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `browser-bridge-response-${bridgeSessionId}-${now}`, projectId, timestamp: now, type: "browser-bridge", title: "Browser bridge response pasted", summary: `${session.title} now has pasted browser response text awaiting feedback creation.`, linkedEntityIds: [session.id, session.linkedSessionPackId], source: "Browser Companion Bridge",
    }], updatedAt: now });
    return nextSession;
  };

  const createExecutionFeedbackFromBridge = (projectId: string, bridgeSessionId: string, responseText?: string) => {
    const project = findProject(projectId);
    const session = project?.browserBridgeSessions?.find((item) => item.id === bridgeSessionId);
    const finalResponseText = responseText?.trim() || session?.responseText?.trim() || "";
    if (!project || !session || !finalResponseText) return undefined;
    const pack = (project.codexSessionPacks ?? []).find((item) => item.id === session.linkedSessionPackId);
    const parsed = parseBrowserBridgeResponse(finalResponseText);
    const feedback = buildCodexExecutionFeedback(project, {
      title: `${session.title} feedback`,
      rawReport: ["Browser Bridge source: pasted response from user-controlled browser session.", "No API cost. ProjectBrain only prepared the prompt and parsed this pasted response.", "", parsed.rawReport].join("\n"),
      linkedHandoffId: session.linkedHandoffId, linkedHandoffReviewId: pack?.linkedHandoffReviewId,
      linkedDeliveryPackageId: pack?.linkedDeliveryPackageId, linkedWorkPlanId: pack?.linkedWorkPlanId,
      linkedRepoStateSnapshotId: pack?.linkedRepoStateSnapshotId,
      notes: `Created from Browser Bridge session ${session.id}. Evidence requires review before acceptance.`,
    });
    const handoff = feedback.linkedHandoffId ? project.codexHandoffs?.find((item) => item.id === feedback.linkedHandoffId) : undefined;
    const review = feedback.linkedHandoffReviewId ? project.handoffReviews?.find((item) => item.id === feedback.linkedHandoffReviewId) : undefined;
    const comparison = compareFeedbackToHandoff(project, feedback, handoff, review);
    const now = clock();
    const nextFeedback: CodexExecutionFeedback = { ...feedback, warnings: Array.from(new Set([...feedback.warnings, ...parsed.warnings, ...comparison.unresolvedSafeguards, "Browser Bridge feedback is user-pasted evidence and must be reviewed before acceptance."])), evidenceStatus: "needs-review", updatedAt: now };
    const nextSession: BrowserBridgeSession = { ...session, responseText: finalResponseText, linkedFeedbackId: nextFeedback.id, status: "feedback-created", updatedAt: now, statusTimeline: [...session.statusTimeline, ...(session.responseText?.trim() ? [] : [{ status: "response-pasted" as const, at: now, note: "Browser response saved while creating feedback draft." }]), { status: "feedback-created", at: now, note: "Draft execution feedback created from browser response." }] };
    updateProject({ ...project, codexExecutionFeedback: [nextFeedback, ...(project.codexExecutionFeedback ?? [])], browserBridgeSessions: (project.browserBridgeSessions ?? []).map((item) => item.id === bridgeSessionId ? nextSession : item), starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `browser-bridge-feedback-${nextFeedback.id}-${now}`, projectId, timestamp: now, type: "browser-bridge", title: "Browser bridge feedback draft created", summary: `${nextFeedback.title} created from a no-API-cost browser bridge response and marked needs-review.`, linkedEntityIds: [session.id, session.linkedSessionPackId, nextFeedback.id, session.linkedHandoffId ?? ""].filter(Boolean), source: "Browser Companion Bridge",
    }], updatedAt: now });
    return nextFeedback;
  };

  return { createBrowserBridgeSession, updateBrowserBridgeSessionStatus, pasteBrowserBridgeResponse, createExecutionFeedbackFromBridge };
};
