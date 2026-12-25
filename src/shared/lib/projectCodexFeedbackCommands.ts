import type { CodexExecutionEvidenceStatus, CodexHandoff, HandoffReviewDecision, Project, RepoStateSnapshot } from "./model";
import { buildCodexExecutionFeedback, compareFeedbackToHandoff } from "./codexExecutionFeedback";
import {
  generateCodexHandoffFromDeliveryPackage,
  generateCodexHandoffFromRepoState,
  generateCodexHandoffFromWorkPlan,
} from "./codexHandoff";
import { generateHandoffReview as buildHandoffReview } from "./handoffReview";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void;
  now?: () => string;
};

type FeedbackInput = Parameters<typeof buildCodexExecutionFeedback>[1];

export const createProjectCodexFeedbackCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const generateHandoffReview = (projectId: string, handoffId: string) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const review = buildHandoffReview(project, handoffId);
    if (!review) return undefined;
    const existing = project.handoffReviews?.find((item) => item.id === review.id);
    const nextReview = existing
      ? { ...review, createdAt: existing.createdAt, decision: existing.decision, decisionAt: existing.decisionAt, reviewerNotes: existing.reviewerNotes }
      : review;
    const now = clock();
    updateProject({
      ...project,
      handoffReviews: existing
        ? (project.handoffReviews ?? []).map((item) => item.id === review.id ? nextReview : item)
        : [nextReview, ...(project.handoffReviews ?? [])],
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-${review.id}-${now}`, projectId, timestamp: now, type: "project update",
        title: existing ? "Handoff impact review refreshed" : "Handoff impact review generated",
        summary: `${review.title} simulates ${review.simulatedFileImpacts.length} file impacts, highest risk ${review.riskSummary.highestRisk}, validation coverage ${review.validationCoverage.coverageScore}% and recommended decision ${review.recommendedReviewDecision}.`,
        linkedEntityIds: [review.id, review.handoffId, ...review.simulatedFileImpacts.map((impact) => impact.path)],
        source: "Handoff Review & Diff Simulation",
      }],
    });
    return nextReview;
  };

  const updateHandoffReviewDecision = (projectId: string, reviewId: string, decision: HandoffReviewDecision, notes = "") => {
    const project = findProject(projectId);
    const review = project?.handoffReviews?.find((item) => item.id === reviewId);
    if (!project || !review) return;
    const now = clock();
    updateProject({
      ...project,
      handoffReviews: (project.handoffReviews ?? []).map((item) => item.id === reviewId ? { ...item, decision, reviewerNotes: notes, decisionAt: now, updatedAt: now } : item),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-decision-${reviewId}-${now}`, projectId, timestamp: now, type: "project update",
        title: `Handoff review ${decision}`, summary: `${review.title} decision set to ${decision}. ${notes || "No reviewer note."}`,
        linkedEntityIds: [review.id, review.handoffId], source: "Handoff Review & Diff Simulation",
      }],
    });
  };

  const saveCodexExecutionFeedback = (projectId: string, input: FeedbackInput) => {
    const project = findProject(projectId);
    if (!project || !input.rawReport.trim()) return undefined;
    const feedback = buildCodexExecutionFeedback(project, input);
    const handoff = feedback.linkedHandoffId ? project.codexHandoffs?.find((item) => item.id === feedback.linkedHandoffId) : undefined;
    const review = feedback.linkedHandoffReviewId ? project.handoffReviews?.find((item) => item.id === feedback.linkedHandoffReviewId) : undefined;
    const comparison = compareFeedbackToHandoff(project, feedback, handoff, review);
    const nextFeedback = {
      ...feedback,
      warnings: Array.from(new Set([...feedback.warnings, ...comparison.unresolvedSafeguards])),
      evidenceStatus: (comparison.unresolvedSafeguards.length || feedback.outcome === "failed" ? "needs-review" : "draft") as CodexExecutionEvidenceStatus,
    };
    const now = clock();
    updateProject({
      ...project,
      codexExecutionFeedback: [nextFeedback, ...(project.codexExecutionFeedback ?? [])],
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-${nextFeedback.id}-${now}`, projectId, timestamp: now, type: "project update", title: "Codex execution feedback captured",
        summary: `${nextFeedback.title} captured ${nextFeedback.changedFiles.length} claimed changed files, ${nextFeedback.validationResults.length} validation ${nextFeedback.validationResults.length === 1 ? "result" : "results"}, outcome ${nextFeedback.outcome} and evidence status ${nextFeedback.evidenceStatus}. This is user-provided execution evidence, not live git truth.`,
        linkedEntityIds: [nextFeedback.id, nextFeedback.linkedHandoffId ?? "", nextFeedback.linkedHandoffReviewId ?? "", nextFeedback.linkedDeliveryPackageId ?? "", ...nextFeedback.resolvedGapIds].filter(Boolean),
        source: "Codex Execution Feedback Intake",
      }],
    });
    return nextFeedback;
  };

  const updateCodexExecutionFeedbackStatus = (projectId: string, feedbackId: string, evidenceStatus: CodexExecutionEvidenceStatus, notes = "") => {
    const project = findProject(projectId);
    const feedback = project?.codexExecutionFeedback?.find((item) => item.id === feedbackId);
    if (!project || !feedback) return;
    const now = clock();
    const snapshotId = `repo-state-${projectId}-execution-evidence-${feedbackId}`;
    const acceptedSnapshot: RepoStateSnapshot | undefined = evidenceStatus === "accepted" ? {
      id: snapshotId, projectId, title: `${feedback.title} execution evidence snapshot`,
      summary: `ProjectBrain-derived repo state update from accepted user-provided Codex feedback: ${feedback.changedFiles.length} claimed changed files, ${feedback.validationResults.length} validation ${feedback.validationResults.length === 1 ? "result" : "results"}, ${feedback.unresolvedIssues.length} unresolved ${feedback.unresolvedIssues.length === 1 ? "issue" : "issues"}. This is evidence intake, not live filesystem truth.`,
      createdAt: now, updatedAt: now, status: "current", inventorySource: "projectbrain-derived",
      repositoryProfile: ["user-provided-execution-evidence", `outcome:${feedback.outcome}`, `evidence:${evidenceStatus}`],
      knownRootFiles: feedback.changedFiles.map((file) => file.path).filter((path) => !path.includes("/")).slice(0, 20),
      knownDirectories: Array.from(new Set(feedback.changedFiles.map((file) => file.path.split("/").slice(0, -1).join("/")).filter(Boolean))).slice(0, 30),
      plannedFiles: feedback.changedFiles.map((file) => file.path).slice(0, 80),
      touchedAreas: Array.from(new Set(feedback.changedFiles.map((file) => file.path.split("/")[0] || "root"))),
      gaps: feedback.newGapCandidates.map((gap) => ({ id: `${snapshotId}-${gap.id}`, severity: gap.severity, area: gap.area === "testing" ? "validation" : gap.area === "runtime" ? "implementation" : "handoff", title: `Feedback candidate: ${gap.title}`, recommendation: gap.suggestedAction, relatedPaths: gap.suggestedFiles, sourceEntityIds: [feedback.id, gap.id], relatedSkillIds: gap.linkedSkillIds })),
      nextRecommendedActions: feedback.followUps.length ? feedback.followUps.map((item) => item.suggestedAction).slice(0, 5) : ["Continue with the next reviewed work-plan item."],
      validationCommands: feedback.validationResults.map((item) => item.command),
      handoffNotes: ["Accepted execution feedback is user-provided evidence.", "Do not treat this snapshot as live git truth without a separate repository verification pass.", "Use unresolved issues and failed validation as candidates for follow-up gaps or handoffs."],
      linkedBlueprintIds: [], linkedExpansionBriefIds: [],
      linkedDeliveryPackageIds: feedback.linkedDeliveryPackageId ? [feedback.linkedDeliveryPackageId] : [],
      linkedWorkPlanIds: feedback.linkedWorkPlanId ? [feedback.linkedWorkPlanId] : [], linkedRepositoryIntakeIds: [],
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    } : undefined;
    updateProject({
      ...project,
      codexExecutionFeedback: (project.codexExecutionFeedback ?? []).map((item) => item.id === feedbackId ? { ...item, evidenceStatus, notes, updatedAt: now } : item),
      repoStateSnapshots: acceptedSnapshot ? [acceptedSnapshot, ...(project.repoStateSnapshots ?? []).map((snapshot) => snapshot.status === "current" ? { ...snapshot, status: "superseded" as const, updatedAt: now } : snapshot)] : project.repoStateSnapshots,
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-feedback-${feedbackId}-${evidenceStatus}-${now}`, projectId, timestamp: now, type: "project update", title: `Execution feedback ${evidenceStatus}`,
        summary: evidenceStatus === "accepted" ? `${feedback.title} accepted as execution evidence and converted into a ProjectBrain-derived repo state snapshot. This still is not live git truth.` : `${feedback.title} marked ${evidenceStatus}. ${notes || "No reviewer note."}`,
        linkedEntityIds: [feedback.id, feedback.linkedHandoffId ?? "", acceptedSnapshot?.id ?? "", ...feedback.resolvedGapIds].filter(Boolean), source: "Codex Execution Feedback Intake",
      }],
    });
  };

  const createFollowUpHandoffFromFeedback = (projectId: string, feedbackId: string) => {
    const project = findProject(projectId);
    const feedback = project?.codexExecutionFeedback?.find((item) => item.id === feedbackId && !item.archived);
    if (!project || !feedback) return undefined;
    const sourceId = feedback.linkedDeliveryPackageId ?? feedback.linkedWorkPlanId ?? feedback.linkedRepoStateSnapshotId;
    const sourceType = feedback.linkedDeliveryPackageId ? "delivery-package" : feedback.linkedWorkPlanId ? "work-plan" : feedback.linkedRepoStateSnapshotId ? "repo-state-snapshot" : undefined;
    if (!sourceId || !sourceType) return undefined;
    const baseHandoff = sourceType === "delivery-package" ? generateCodexHandoffFromDeliveryPackage(project, sourceId) : sourceType === "work-plan" ? generateCodexHandoffFromWorkPlan(project, sourceId) : generateCodexHandoffFromRepoState(project, sourceId);
    if (!baseHandoff) return undefined;
    const now = clock();
    const handoff: CodexHandoff = {
      ...baseHandoff, id: `${baseHandoff.id}-follow-up-${feedback.id}`, title: `${feedback.title} follow-up handoff`,
      objective: `Resolve follow-ups from accepted/pending Codex execution feedback: ${feedback.followUps.map((item) => item.title).join("; ") || feedback.summary}`,
      contextSummary: `${baseHandoff.contextSummary} Follow-up source: ${feedback.title}. Evidence status ${feedback.evidenceStatus}. This is based on user-provided execution evidence, not live git truth.`,
      expectedFileChanges: Array.from(new Set([...baseHandoff.expectedFileChanges, ...feedback.changedFiles.map((file) => `${file.action.toUpperCase()} ${file.path}: follow up from execution feedback`)])),
      warnings: Array.from(new Set([...baseHandoff.warnings, ...feedback.warnings, "Follow-up generated from execution feedback; verify against real repository before editing."])), updatedAt: now,
    };
    updateProject({ ...project, codexHandoffs: [handoff, ...(project.codexHandoffs ?? [])], starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `log-feedback-follow-up-${feedback.id}-${now}`, projectId, timestamp: now, type: "project update", title: "Execution feedback follow-up handoff created",
      summary: `${feedback.title} produced a follow-up handoff for ${feedback.followUps.length} follow-up ${feedback.followUps.length === 1 ? "item" : "items"}.`, linkedEntityIds: [feedback.id, handoff.id], source: "Codex Execution Feedback Intake",
    }] });
    return handoff;
  };

  return { generateHandoffReview, updateHandoffReviewDecision, saveCodexExecutionFeedback, updateCodexExecutionFeedbackStatus, createFollowUpHandoffFromFeedback };
};
