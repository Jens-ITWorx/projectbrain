import type { Project } from "./model";

type Dependencies = { findProject: (projectId: string) => Project | undefined; updateProject: (project: Project) => void; now?: () => string };
type ReviewDecision = "accepted" | "rejected" | "edited" | "merged" | "converted" | "pending";

export const createProjectFirstRunLifecycleCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const markFirstRunActionDone = (projectId: string, actionId: string) => {
    const project = findProject(projectId);
    if (!project?.firstRun || !project.firstRun.nextActions.some((action) => action.id === actionId)) return false;
    updateProject({ ...project, health: Math.min(100, project.health + 2), firstRun: { ...project.firstRun,
      nextActions: project.firstRun.nextActions.map((action) => action.id === actionId ? { ...action, status: "done" } : action),
      lanes: project.firstRun.lanes?.map((lane) => ({ ...lane, progress: actionId.includes(lane.id) || actionId.includes("review") && lane.id === "review" ? Math.min(100, lane.progress + 25) : lane.progress, status: actionId.includes(lane.id) || actionId.includes("review") && lane.id === "review" ? "active" : lane.status })),
      lastExecutedAt: clock(),
    } });
    return true;
  };

  const decideStarterReviewItem = (projectId: string, itemId: string, decision: ReviewDecision, note?: string) => {
    const project = findProject(projectId);
    const target = project?.starterReviewItems?.find((item) => item.id === itemId);
    if (!project || !target) return false;
    const now = clock();
    updateProject({ ...project,
      starterReviewItems: (project.starterReviewItems ?? []).map((item) => item.id === itemId ? { ...item, attribution: { ...item.attribution, approvalState: decision === "accepted" ? "approved" as const : decision === "rejected" ? "rejected" as const : "pending" as const }, verificationState: decision === "accepted" ? "verified" as const : item.verificationState, updatedAt: now } : item),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), { id: `log-review-${itemId}-${now}`, projectId, timestamp: now, type: "project update", title: `Starter review ${decision}`, summary: `${target.title} was marked ${decision}${note ? `: ${note}` : "."}`, linkedEntityIds: [itemId], source: "Review Queue" }],
    });
    return true;
  };

  return { markFirstRunActionDone, decideStarterReviewItem };
};
