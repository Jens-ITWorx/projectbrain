import type { GuidedWorkSessionClosureState, GuidedWorkSessionEvidence, Project } from "./model";
import { getGuidedWorkSession } from "./projectGuidedWorkSession";
import {
  buildGuidedSessionRoutingNote,
  createGuidedSessionFollowUpReviewItem,
  getGuidedSessionRoutingState,
  guidedSessionFollowUpReviewId,
  guidedSessionRoutingLabels,
  routingStateForGuidedSessionClosure,
} from "./evidenceRouting";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
  makeId?: (projectId: string) => string;
};

type RecordInput = { completedChecklistIds: string[]; evidenceNote: string };
type ClosureInput = { closureState: GuidedWorkSessionClosureState; closureNote?: string };

export const createProjectGuidedSessionCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString(), makeId = (projectId) => `guided-session-${projectId}-${Date.now().toString(36)}` }: Dependencies) => {
  const recordGuidedWorkSessionEvidence = (projectId: string, input: RecordInput) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const session = getGuidedWorkSession(project);
    const completedIds = new Set(input.completedChecklistIds);
    const recordId = makeId(projectId);
    const record: GuidedWorkSessionEvidence = {
      id: recordId, projectId, createdAt: now, updatedAt: now, title: session.title, objective: session.objective,
      route: session.route, phaseLabel: session.phaseLabel, sourceLabel: session.sourceLabel, proof: session.proof,
      evidenceNote: input.evidenceNote.trim() || "Session completed without an additional evidence note.",
      checklist: session.checklist.map((item) => ({ ...item, completed: completedIds.has(item.id) })),
      completedChecklistIds: session.checklist.filter((item) => completedIds.has(item.id)).map((item) => item.id),
      validationCommands: session.validationCommands, linkedEntityIds: [recordId, session.route], status: "completed",
      closureState: "needs-review", closureNote: "", routingState: "not-routed",
      routingNote: "Awaiting evidence closure before routing this session into project state.", routedEntityIds: [],
    };
    updateProject({ ...project, guidedWorkSessions: [record, ...(project.guidedWorkSessions ?? [])], starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `log-${recordId}-${now}`, projectId, timestamp: now, type: "guided work session", title: "Guided work session evidence saved",
      summary: `${record.title} completed with ${record.completedChecklistIds.length}/${record.checklist.length} checklist items and saved to Project History.`,
      linkedEntityIds: [record.id, ...record.linkedEntityIds], source: "Guided Work Session",
    }], updatedAt: now });
    return record;
  };

  const updateGuidedWorkSessionClosure = (projectId: string, sessionId: string, input: ClosureInput) => {
    const project = findProject(projectId);
    const session = project?.guidedWorkSessions?.find((item) => item.id === sessionId);
    if (!project || !session) return undefined;
    const now = clock();
    const closureNote = input.closureNote?.trim() ?? "";
    const routingState = routingStateForGuidedSessionClosure(input.closureState);
    const followUpReviewId = guidedSessionFollowUpReviewId(sessionId);
    const existingReviewItems = project.starterReviewItems ?? [];
    const existingFollowUpReview = existingReviewItems.find((item) => item.id === followUpReviewId);
    const followUpReview = routingState === "review-follow-up" ? createGuidedSessionFollowUpReviewItem(projectId, session, now, closureNote, existingFollowUpReview) : undefined;
    const resolvedFollowUpReview = !followUpReview && existingFollowUpReview ? {
      ...existingFollowUpReview,
      attribution: { ...existingFollowUpReview.attribution, approvalState: input.closureState === "accepted" ? "approved" as const : input.closureState === "rejected" ? "rejected" as const : existingFollowUpReview.attribution.approvalState },
      verificationState: input.closureState === "accepted" ? "verified" as const : input.closureState === "rejected" ? "blocked" as const : existingFollowUpReview.verificationState,
      suggestedAction: input.closureState === "accepted" ? "Follow-up resolved because the guided evidence was accepted as release proof." : input.closureState === "rejected" ? "Follow-up closed because the guided evidence was rejected and kept audit-only." : existingFollowUpReview.suggestedAction,
      linkedGuidedSessionId: session.id, linkedHistoryEntryId: `guided-session:${session.id}`,
      returnRoute: `/projects/${projectId}/history?entryId=${encodeURIComponent(`guided-session:${session.id}`)}`,
    } : undefined;
    const routedEntityIds = Array.from(new Set([session.id, ...session.linkedEntityIds, ...(followUpReview ? [followUpReview.id] : []), ...(resolvedFollowUpReview ? [resolvedFollowUpReview.id] : [])]));
    const nextSession: GuidedWorkSessionEvidence = { ...session, closureState: input.closureState, closureNote, closedAt: now, closedBy: "operator", routingState, routingNote: buildGuidedSessionRoutingNote(input.closureState, closureNote), routedEntityIds, routedAt: now, routedBy: "operator", updatedAt: now };
    const nextReviewItems = followUpReview ? existingFollowUpReview ? existingReviewItems.map((item) => item.id === followUpReview.id ? followUpReview : item) : [followUpReview, ...existingReviewItems] : resolvedFollowUpReview ? existingReviewItems.map((item) => item.id === resolvedFollowUpReview.id ? resolvedFollowUpReview : item) : existingReviewItems;
    const routingLabel = guidedSessionRoutingLabels[getGuidedSessionRoutingState(nextSession)];
    updateProject({ ...project, guidedWorkSessions: (project.guidedWorkSessions ?? []).map((item) => item.id === sessionId ? nextSession : item), starterReviewItems: nextReviewItems, starterOperatingLog: [...(project.starterOperatingLog ?? []),
      { id: `log-guided-session-closure-${sessionId}-${now}`, projectId, timestamp: now, type: "guided work session", title: "Guided work session evidence closure updated", summary: `${session.title} marked ${input.closureState}${nextSession.closureNote ? `: ${nextSession.closureNote}` : "."}`, linkedEntityIds: [session.id, ...session.linkedEntityIds], source: "Project History" },
      { id: `log-guided-session-routing-${sessionId}-${now}`, projectId, timestamp: now, type: routingState === "release-proof" ? "release proof" : routingState === "review-follow-up" ? "review queue" : "guided work session", title: "Guided work session evidence routed", summary: `${session.title} routed as ${routingLabel}. ${nextSession.routingNote}`, linkedEntityIds: routedEntityIds, source: "Project History" },
    ], updatedAt: now });
    return nextSession;
  };

  return { recordGuidedWorkSessionEvidence, updateGuidedWorkSessionClosure };
};
