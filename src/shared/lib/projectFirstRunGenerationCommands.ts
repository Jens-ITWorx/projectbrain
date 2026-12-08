import type { Project, ReviewQueueItem } from "./model";
import { getContextPacksForProject } from "./projectbrainSelectors";

type Dependencies = { findProject: (projectId: string) => Project | undefined; updateProject: (project: Project) => void; now?: () => string; makeSprintId?: () => string };

export const createProjectFirstRunGenerationCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString(), makeSprintId = () => `first-run-sprint-${Date.now().toString(36)}` }: Dependencies) => {
  const runFirstRunStarterSprint = (projectId: string) => {
    const project = findProject(projectId);
    if (!project?.firstRun) return undefined;
    const now = clock();
    const sprintId = makeSprintId();
    if (project.firstRun.sprints?.some((sprint) => sprint.id === sprintId)) return undefined;
    const docsToGenerate = (project.starterDocumentationItems ?? []).slice(0, 3).map((doc) => ({ ...doc, status: "AI-generated" as const, lastUpdated: now, contextSelectionSummary: `${doc.contextSelectionSummary ?? "Seeded by project setup."} Prepared by the starter sprint and waiting for review.` }));
    const generatedDocIds = docsToGenerate.map((doc) => doc.id);
    const sprintReviewId = `rq-${sprintId}`;
    const sprintReview: ReviewQueueItem = { id: sprintReviewId, projectId, type: "documentation update", title: "Review first-run starter sprint output", description: `Review the first generated starter documentation bundle: ${generatedDocIds.join(", ")}.`, priority: "important", source: "First-run starter sprint", confidence: 74, evidenceStrength: "medium", verificationState: "needs evidence", suggestedAction: "Review the generated draft bundle before exporting or using it as implementation context.", availableActions: ["accept", "edit", "reject"], attribution: { createdBy: "chatgpt", approvalState: "pending" }, createdAt: now };
    updateProject({ ...project, health: Math.min(100, project.health + 5), healthStatus: project.health > 72 ? "healthy" : "warn",
      starterDocumentationItems: [...docsToGenerate, ...(project.starterDocumentationItems ?? []).filter((doc) => !generatedDocIds.includes(doc.id))],
      starterReviewItems: (project.starterReviewItems ?? []).some((item) => item.id === sprintReviewId) ? project.starterReviewItems : [...(project.starterReviewItems ?? []), sprintReview],
      starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: `log-${sprintId}`, projectId, timestamp: now, type: "project update", title: "First-run starter sprint executed", summary: `Generated ${generatedDocIds.length} starter documentation drafts and queued a review item.`, linkedEntityIds: generatedDocIds, source: "ProjectBrain local starter sprint" }],
      featureGroups: project.featureGroups.map((group) => ({ ...group, features: group.features.map((feature) => ({ ...feature, status: feature.id === "f-blueprint-docs" ? "In Progress" : feature.status, tasks: feature.tasks.map((task) => ["T-WIZ-01", "T-WIZ-02"].includes(task.id) ? { ...task, status: "In Progress" as const } : task) })) })),
      firstRun: { ...project.firstRun,
        nextActions: project.firstRun.nextActions.map((action) => ["first-run-context", "first-run-blueprint"].includes(action.id) ? { ...action, status: "done" } : action),
        lanes: project.firstRun.lanes?.map((lane) => ({ ...lane, progress: lane.id === "architect" || lane.id === "documentation" ? Math.min(100, lane.progress + 40) : lane.id === "review" ? Math.min(100, lane.progress + 20) : lane.progress, status: lane.id === "architect" || lane.id === "documentation" ? "done" : lane.id === "review" ? "active" : lane.status, nextStep: lane.id === "review" ? "Review the generated starter sprint bundle." : lane.nextStep })),
        sprints: [...(project.firstRun.sprints ?? []), { id: sprintId, createdAt: now, title: "First-run starter sprint", summary: `Prepared ${generatedDocIds.length} starter documentation drafts and queued a review-gated follow-up.`, generatedDocumentationItemIds: generatedDocIds, generatedReviewItemIds: [sprintReviewId], completedActionIds: ["first-run-context", "first-run-blueprint"] }], lastExecutedAt: now,
      },
    });
    return sprintId;
  };

  const generateFirstImplementationTask = (projectId: string) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const taskId = `first-implementation-task-${projectId}`;
    const reviewItemId = `rq-${taskId}`;
    const firstSlice = project.firstRun?.firstSlice || project.workspaceState?.primaryObjective || project.description;
    const activeContextPack = project.starterContextPacks?.[0] ?? getContextPacksForProject(projectId)[0];
    const existing = project.starterReviewItems ?? [];
    const existingItem = existing.find((item) => item.id === reviewItemId || item.source === "Guided start execution flow");
    const reviewItem = { ...(existingItem ?? {}), id: existingItem?.id ?? reviewItemId, projectId, type: "task candidate" as const, title: "Review first implementation task", description: `Prepare the first implementation task for: ${firstSlice}. Use ${activeContextPack?.title ?? "the active context pack"}, the first-run brief and accepted starter documentation.`, priority: "important" as const, source: "Guided start execution flow", confidence: 78, evidenceStrength: "medium" as const, verificationState: "needs evidence" as const, suggestedAction: "Accept this task candidate after checking the first slice, context pack and expected output. Then use Prompt Builder or Codex Task Preview to execute it.", availableActions: ["accept", "edit", "reject", "convert"] as Array<"accept" | "edit" | "reject" | "convert">, attribution: { createdBy: "chatgpt" as const, originalInput: firstSlice, approvalState: existingItem?.attribution?.approvalState ?? "pending" as const }, createdAt: existingItem?.createdAt ?? now, updatedAt: now };
    updateProject({ ...project, health: existingItem ? project.health : Math.min(100, project.health + 3), starterReviewItems: existingItem ? existing.map((item) => item.id === existingItem.id ? reviewItem : item) : [reviewItem, ...existing], starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: existingItem ? `log-${taskId}-refreshed-${now}` : `log-${taskId}`, projectId, timestamp: now, type: "project update", title: existingItem ? "First implementation task refreshed" : "First implementation task generated", summary: existingItem ? `Refreshed the existing review-gated implementation task for the first slice: ${firstSlice}.` : `Queued a review-gated implementation task for the first slice: ${firstSlice}.`, linkedEntityIds: [reviewItem.id, activeContextPack?.id].filter(Boolean) as string[], source: "Guided Start-to-Execution Flow" }], firstRun: project.firstRun ? { ...project.firstRun, nextActions: project.firstRun.nextActions.map((action) => action.id === "first-run-implementation" || action.label.toLowerCase().includes("implementation") ? { ...action, status: "done" as const, route: `/projects/${projectId}/review-queue` } : action), lanes: project.firstRun.lanes?.map((lane) => ({ ...lane, progress: lane.id === "delivery" ? Math.max(lane.progress, 70) : lane.id === "review" ? Math.max(lane.progress, 60) : lane.progress, status: lane.id === "delivery" ? "active" as const : lane.status, nextStep: lane.id === "delivery" ? "Review the first implementation task before executing it from Prompt Builder or Codex Task Preview." : lane.nextStep })), lastExecutedAt: now } : project.firstRun });
    return reviewItem;
  };

  return { runFirstRunStarterSprint, generateFirstImplementationTask };
};
